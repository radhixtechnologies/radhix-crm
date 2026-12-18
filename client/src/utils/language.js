import { useSyncExternalStore } from 'react';

const hindi = {
  "Home": "होम",
  "Overview": "सारांश",
  "Deal Cashflow & Expenses": "डील की आय और खर्च",
  "Suites Hub": "सभी सुइट",
  "Reports & Analytics": "रिपोर्ट और विश्लेषण",
  "Plans & Quotas": "प्लान और सीमाएँ",
  "Branch Hub": "शाखाएँ",
  "Workflow Automations": "वर्कफ़्लो ऑटोमेशन",
  "Brand & Theme": "ब्रांड और थीम",
  "Booking & Retention": "बुकिंग और ग्राहक जुड़ाव",
  "Audit Trail": "ऑडिट रिकॉर्ड",
  "System Settings": "सिस्टम सेटिंग्स",
  "My Workspace": "मेरा कार्यक्षेत्र",
  "My work": "मेरा काम",
  "My Profile": "मेरी प्रोफ़ाइल",
  "My Attendance": "मेरी उपस्थिति",
  "My Leaves": "मेरी छुट्टियाँ",
  "My Tasks": "मेरे कार्य",
  "Projects": "प्रोजेक्ट",
  "Daily Work Update": "दैनिक कार्य रिपोर्ट",
  "Approvals Hub": "मंज़ूरी केंद्र",
  "Notice Board": "सूचना पट्ट",
  "My Timesheets": "मेरी टाइमशीट",
  "My Performance": "मेरा प्रदर्शन",
  "Salary Slips": "वेतन पर्चियाँ",
  "Reimbursements": "खर्च की वापसी",
  "Sales CRM": "बिक्री",
  "Dashboard": "डैशबोर्ड",
  "Sales planner": "बिक्री योजना",
  "Leads": "लीड",
  "Tracking": "ट्रैकिंग",
  "Follow-ups": "फ़ॉलो-अप",
  "Daily Activity": "दैनिक गतिविधि",
  "AI Calling": "एआई कॉलिंग",
  "Routing & Portals": "रूटिंग और पोर्टल",
  "WhatsApp Inbox": "WhatsApp इनबॉक्स",
  "Calendar": "कैलेंडर",
  "Pipeline": "पाइपलाइन",
  "Deals": "डील",
  "Clients": "ग्राहक",
  "Contacts": "संपर्क",
  "Web Forms": "वेब फ़ॉर्म",
  "Documents": "दस्तावेज़",
  "HRM": "मानव संसाधन",
  "Attendance": "उपस्थिति",
  "Leaves": "छुट्टियाँ",
  "Directory": "कर्मचारी सूची",
  "Timesheets": "टाइमशीट",
  "Recruitment": "भर्ती",
  "Performance": "प्रदर्शन",
  "All Reviews": "सभी समीक्षाएँ",
  "Appraisal Cycles": "मूल्यांकन चक्र",
  "Training": "प्रशिक्षण",
  "Skills": "कौशल",
  "Policies": "नीतियाँ",
  "Exit Mgmt": "सेवा समाप्ति",
  "Analytics": "विश्लेषण",
  "Reports": "रिपोर्ट",
  "Finance": "वित्त",
  "Invoices": "चालान",
  "Payments": "भुगतान",
  "Expenses": "खर्च",
  "Payroll": "वेतन",
  "Salary Structures": "वेतन संरचना",
  "Tax Settings": "कर सेटिंग्स",
  "Marketing": "मार्केटिंग",
  "Campaigns": "अभियान",
  "Live Inbox": "लाइव इनबॉक्स",
  "Emails": "ईमेल",
  "Segments": "समूह",
  "Operations": "संचालन",
  "Inventory": "स्टॉक",
  "Support": "सहायता",
  "Subscription Plan": "सदस्यता प्लान",
  "Branch Directory": "शाखा सूची",
  "White-Label Branding": "ब्रांडिंग",
  "Automations": "ऑटोमेशन",
  "Workflow Rules": "वर्कफ़्लो नियम",
  "Settings": "सेटिंग्स",
  "Search": "खोजें",
  "Pinned": "पिन किए गए",
  "Modules": "मॉड्यूल",
  "Quick access": "त्वरित पहुँच",
  "Pin pages": "पेज पिन करें",
  "Arrange": "क्रम बदलें",
  "Done": "पूर्ण",
  "My shortcuts": "मेरे शॉर्टकट",
  "Compact tables": "छोटी तालिकाएँ",
  "Reduce motion": "एनिमेशन कम करें",
  "Matching pages": "मिलते-जुलते पेज",
  "More pages": "अन्य पेज",
  "Search pages or modules": "पेज या मॉड्यूल खोजें",
  "Account security": "खाते की सुरक्षा",
  "Team chat": "टीम चैट",
  "Change Password": "पासवर्ड बदलें",
  "Logout": "लॉग आउट",
  "Notifications": "सूचनाएँ",
  "Notification Center": "सूचना केंद्र",
  "Mark all as read": "सब पढ़ा हुआ मानें",
  "No notifications": "कोई सूचना नहीं",
  "View all": "सभी देखें",
  "All": "सभी",
  "Unread": "अपठित",
  "Clear All": "सभी हटाएँ",
  "Refresh": "रीफ़्रेश करें",
  "Browser alerts": "ब्राउज़र सूचनाएँ",
  "Enable alerts": "सूचनाएँ चालू करें",
  "Disable alerts": "सूचनाएँ बंद करें",
  "No notifications in this view.": "यहाँ कोई सूचना नहीं है।",
  "Plans": "प्लान",
  "Automate": "ऑटोमेशन",
  "Brand": "ब्रांड",
  "System": "सिस्टम",
  "Light": "हल्का",
  "Dark": "गहरा"
};
const key = 'radhix:language';
let language = 'en';
try { if (localStorage.getItem(key) === 'hi') language = 'hi'; } catch { /* session only */ }
document.documentElement.lang = language;
const listeners = new Set();
function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function apply(value) {
  language = value === 'hi' ? 'hi' : 'en';
  document.documentElement.lang = language;
  listeners.forEach(fn => fn());
}
window.addEventListener('storage', event => {
  if (event.key === key) apply(event.newValue);
});
export function setLanguage(value) {
  apply(value);
  try { localStorage.setItem(key, language); } catch { /* session only */ }
}
export function useLanguage() {
  const lang = useSyncExternalStore(subscribe, () => language);
  return { lang, t: text => lang === 'hi' && Object.hasOwn(hindi, text) ? hindi[text] : text };
}
