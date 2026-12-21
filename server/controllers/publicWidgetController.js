const mongoose = require('mongoose');
const Company = require('../models/Company');
const WebhookLog = require('../models/WebhookLog');
const { getTenantCompanyId } = require('../utils/tenantHelper');
const { intakeLeadWithRouting } = require('../utils/leadIntake');
const { emitTenantEvent } = require('../utils/realtimeHub');

const sanitizeHexColor = (val) => {
  const s = String(val || '').trim();
  return /^#[0-9a-fA-F]{6}$/.test(s) ? s : '#4f46e5';
};

// Zero-dependency embeddable website lead/chat bubble script
exports.serveWidgetScript = (req, res) => {
  const script = `(function(){
  var s=document.currentScript;
  if(!s)return;
  var cid=s.getAttribute('data-company-id')||'';
  if(!cid)return;
  var origin=new URL(s.src).origin;
  var base=origin+'/api/public/widget/'+encodeURIComponent(cid);
  function el(t,p,c){var e=document.createElement(t);if(p)Object.keys(p).forEach(function(k){if(k==='style')Object.assign(e.style,p[k]);else e.setAttribute(k,p[k]);});if(c)e.textContent=c;return e;}
  fetch(base+'/config').then(function(r){return r.json();}).then(function(res){
    var cfg=(res&&res.data)||{};
    if(cfg.enabled===false)return;
    var color=/^#[0-9a-fA-F]{6}$/.test(cfg.primaryColor||'')?cfg.primaryColor:'#4f46e5';
    var btn=el('button',{type:'button','aria-label':'Open inquiry chat',style:{position:'fixed',right:'20px',bottom:'20px',zIndex:'2147483000',width:'56px',height:'56px',borderRadius:'999px',border:'none',background:color,color:'#fff',fontSize:'22px',cursor:'pointer',boxShadow:'0 12px 28px rgba(15,23,42,0.28)'}},'💬');
    var box=el('div',{style:{position:'fixed',right:'20px',bottom:'88px',zIndex:'2147483000',width:'320px',maxWidth:'calc(100vw - 32px)',background:'#fff',borderRadius:'16px',boxShadow:'0 24px 60px rgba(15,23,42,0.25)',fontFamily:'system-ui,sans-serif',overflow:'hidden',display:'none',border:'1px solid #e2e8f0'}});
    var head=el('div',{style:{background:color,color:'#fff',padding:'14px 16px',display:'flex',justifyContent:'space-between',alignItems:'center'}});
    head.appendChild(el('strong',{style:{fontSize:'15px'}},cfg.title||'Chat with Us'));
    var x=el('button',{type:'button',style:{background:'transparent',border:'none',color:'#fff',fontSize:'18px',cursor:'pointer'}},'×');
    head.appendChild(x);
    var body=el('div',{style:{padding:'14px 16px',display:'flex',flexDirection:'column',gap:'9px'}});
    body.appendChild(el('p',{style:{margin:'0 0 4px',fontSize:'12.5px',color:'#475569',lineHeight:'1.45'}},cfg.greeting||'Share your details and our team will call you back shortly.'));
    var form=el('form',{style:{display:'flex',flexDirection:'column',gap:'8px'}});
    var inName=el('input',{required:'',placeholder:'Your Name *',style:{padding:'9px 10px',borderRadius:'8px',border:'1px solid #cbd5e1',fontSize:'13px'}});
    var inPhone=el('input',{required:'',placeholder:'Phone / WhatsApp *',style:{padding:'9px 10px',borderRadius:'8px',border:'1px solid #cbd5e1',fontSize:'13px'}});
    var inMsg=el('textarea',{rows:'2',placeholder:'How can we help?',style:{padding:'9px 10px',borderRadius:'8px',border:'1px solid #cbd5e1',fontSize:'13px',resize:'vertical'}});
    var sub=el('button',{type:'submit',style:{padding:'10px',borderRadius:'8px',border:'none',background:color,color:'#fff',fontWeight:'700',fontSize:'13px',cursor:'pointer'}},'Request Callback');
    var note=el('div',{style:{fontSize:'12px',color:'#059669',display:'none'}});
    form.append(inName,inPhone,inMsg,sub,note);
    body.appendChild(form);
    if(cfg.whatsappNumber){
      var cleanWa=String(cfg.whatsappNumber).replace(/\\D/g,'');
      if(cleanWa){
        var wa=el('a',{href:'https://wa.me/'+(cleanWa.length===10?'91'+cleanWa:cleanWa),target:'_blank',rel:'noopener noreferrer',style:{textAlign:'center',padding:'8px',borderRadius:'8px',background:'#dcfce7',color:'#166534',textDecoration:'none',fontSize:'12.5px',fontWeight:'700'}},'Open WhatsApp Chat');
        body.appendChild(wa);
      }
    }
    box.append(head,body);
    document.body.append(btn,box);
    btn.onclick=function(){box.style.display=box.style.display==='none'?'block':'none';};
    x.onclick=function(){box.style.display='none';};
    form.onsubmit=function(ev){
      ev.preventDefault();
      sub.disabled=true;sub.textContent='Sending...';
      fetch(base+'/lead',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:inName.value,phone:inPhone.value,message:inMsg.value,pageUrl:location.href})})
        .then(function(r){return r.json();})
        .then(function(d){
          note.style.display='block';
          note.style.color=d.success?'#059669':'#dc2626';
          note.textContent=d.success?'Thank you! Our team will contact you soon.':(d.message||'Could not send.');
          if(d.success)form.reset();
        }).catch(function(){note.style.display='block';note.style.color='#dc2626';note.textContent='Network error. Please retry.';})
        .finally(function(){sub.disabled=false;sub.textContent='Request Callback';});
    };
  }).catch(function(){});
})();`;
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=300');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
  res.send(script);
};

exports.getWidgetPublicConfig = async (req, res) => {
  try {
    const { companyId } = req.params;
    if (!mongoose.isValidObjectId(companyId)) {
      return res.status(400).json({ success: false, message: 'Invalid workspace ID' });
    }
    const company = await Company.findById(companyId).select('name widgetSettings').lean();
    if (!company) return res.status(404).json({ success: false, message: 'Workspace not found' });
    const ws = company.widgetSettings || {};
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.json({
      success: true,
      data: {
        enabled: ws.enabled !== false,
        title: ws.title || `Chat with ${company.name}`,
        greeting: ws.greeting || 'Namaste! Share your details and our team will call you back shortly.',
        primaryColor: sanitizeHexColor(ws.primaryColor),
        whatsappNumber: ws.whatsappNumber || '',
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.submitWidgetLead = async (req, res) => {
  try {
    res.setHeader('Access-Control-Allow-Origin', '*');
    const { companyId } = req.params;
    if (!mongoose.isValidObjectId(companyId)) {
      return res.status(400).json({ success: false, message: 'Invalid workspace ID' });
    }
    const { name, phone, email = '', message = '', pageUrl = '' } = req.body || {};
    if (!name || !String(name).trim() || (!String(phone).trim() && !String(email).trim())) {
      return res.status(400).json({ success: false, message: 'Name and phone/email are required.' });
    }

    const company = await Company.findById(companyId).select('_id name widgetSettings').lean();
    if (!company || company.widgetSettings?.enabled === false) {
      return res.status(404).json({ success: false, message: 'Widget is disabled or unavailable.' });
    }

    const summary = [
      message ? String(message).trim().slice(0, 500) : '',
      pageUrl ? `Page: ${String(pageUrl).slice(0, 200)}` : '',
    ].filter(Boolean).join(' | ');

    const result = await intakeLeadWithRouting({
      companyId: company._id,
      sourceLabel: 'Web Widget',
      summaryNote: summary,
      leadFields: {
        name: String(name).trim().slice(0, 120),
        phone: String(phone || '').trim().slice(0, 40),
        email: String(email || '').trim().toLowerCase().slice(0, 160),
        source: 'website',
        status: 'new',
        notes: summary ? [{ content: `Web Widget Inquiry: ${summary}`, addedBy: null }] : [],
      },
    });

    WebhookLog.create({
      company: company._id,
      provider: 'web-widget',
      direction: 'inbound',
      eventType: 'widget_lead',
      status: 'success',
      statusCode: 201,
      payloadSummary: `${name} (${phone || email})`.slice(0, 200),
    }).catch(() => {});

    emitTenantEvent(company._id, 'lead.created', {
      title: `New Web Widget Lead: ${String(name).trim()}`,
      subtitle: phone || email || 'Website Bubble',
      actionUrl: result?.lead?._id ? `/sales/leads/${result.lead._id}` : '/sales/leads',
    });

    res.status(201).json({ success: true, message: 'Lead captured successfully.' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Could not submit inquiry.' });
  }
};

exports.getMyWidgetSettings = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const company = companyId
      ? await Company.findById(companyId).select('name widgetSettings').lean()
      : await Company.findOne().sort({ createdAt: 1 }).select('name widgetSettings').lean();
    if (!company) return res.status(404).json({ success: false, message: 'Workspace not found' });
    res.json({
      success: true,
      data: {
        companyId: company._id,
        companyName: company.name,
        widgetSettings: {
          enabled: company.widgetSettings?.enabled !== false,
          title: company.widgetSettings?.title || 'Chat with Us',
          greeting: company.widgetSettings?.greeting || 'Namaste! Share your details and our team will call you back shortly.',
          primaryColor: sanitizeHexColor(company.widgetSettings?.primaryColor),
          whatsappNumber: company.widgetSettings?.whatsappNumber || '',
        },
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateMyWidgetSettings = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const targetCompany = companyId
      ? await Company.findById(companyId).select('_id')
      : await Company.findOne().sort({ createdAt: 1 }).select('_id');
    if (!targetCompany) return res.status(404).json({ success: false, message: 'Workspace not found' });

    const { enabled, title, greeting, primaryColor, whatsappNumber } = req.body || {};
    const updated = await Company.findByIdAndUpdate(
      targetCompany._id,
      {
        $set: {
          'widgetSettings.enabled': enabled !== false,
          'widgetSettings.title': String(title || 'Chat with Us').trim().slice(0, 80),
          'widgetSettings.greeting': String(greeting || '').trim().slice(0, 240),
          'widgetSettings.primaryColor': sanitizeHexColor(primaryColor),
          'widgetSettings.whatsappNumber': String(whatsappNumber || '').trim().slice(0, 30),
        },
      },
      { new: true }
    ).select('widgetSettings').lean();

    res.json({ success: true, widgetSettings: updated?.widgetSettings });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
