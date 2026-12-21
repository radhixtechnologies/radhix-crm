const Invoice = require('../../models/Invoice');
const Company = require('../../models/Company');
const { getTenantCompanyId } = require('../../utils/tenantHelper');

const escapeCsv = (val) => {
  const s = String(val ?? '');
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
};

const escapeXml = (val) =>
  String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const formatTallyDate = (d) => {
  const dt = new Date(d);
  const y = dt.getFullYear();
  const m = String(dt.getMonth() + 1).padStart(2, '0');
  const day = String(dt.getDate()).padStart(2, '0');
  return `${y}${m}${day}`;
};

const loadScopedInvoices = async (req) => {
  const companyId = await getTenantCompanyId(req.user);
  const { dateFrom, dateTo } = req.query;
  const query = { status: { $ne: 'cancelled' } };
  if (companyId) query.company = companyId;
  if (dateFrom || dateTo) {
    query.issueDate = {};
    if (dateFrom) query.issueDate.$gte = new Date(`${dateFrom}T00:00:00.000Z`);
    if (dateTo) query.issueDate.$lte = new Date(`${dateTo}T23:59:59.999Z`);
  }

  const [invoices, company] = await Promise.all([
    Invoice.find(query)
      .populate('client', 'name company gstin pan stateCode address')
      .sort({ issueDate: -1 })
      .limit(2000)
      .lean(),
    companyId ? Company.findById(companyId).select('name gstin stateCode stateName').lean() : null,
  ]);

  return { invoices, company };
};

const normalizeInvoiceTax = (inv, company) => {
  const subtotal = Number(inv.subtotal) || 0;
  const total = Number(inv.total) || 0;
  const cgst = Number(inv.gstDetails?.cgstAmount) || 0;
  const sgst = Number(inv.gstDetails?.sgstAmount) || 0;
  const igst = Number(inv.gstDetails?.igstAmount) || 0;
  const totalTax = cgst + sgst + igst || Number(inv.tax) || Math.max(0, total - subtotal);
  const buyerGstin = String(inv.billedTo?.gstin || inv.client?.gstin || '').trim().toUpperCase();
  const supplierState = String(company?.stateCode || '').trim();
  const buyerState = String(inv.billedTo?.stateCode || inv.client?.stateCode || buyerGstin.slice(0, 2) || '').trim();
  const isInterState = igst > 0 || Boolean(supplierState && buyerState && supplierState !== buyerState);
  const resolvedCgst = cgst || (!isInterState ? Math.round((totalTax / 2) * 100) / 100 : 0);
  const resolvedSgst = sgst || (!isInterState ? Math.round((totalTax / 2) * 100) / 100 : 0);
  const resolvedIgst = igst || (isInterState ? Math.round(totalTax * 100) / 100 : 0);

  return {
    _id: inv._id,
    invoiceNumber: inv.invoiceNumber,
    issueDate: inv.issueDate,
    buyerName: inv.billedTo?.name || inv.client?.company || inv.client?.name || 'Customer',
    buyerGstin,
    placeOfSupply: buyerState || supplierState || 'NA',
    category: buyerGstin.length >= 15 ? 'B2B' : 'B2C',
    taxableValue: Math.round(subtotal * 100) / 100,
    taxRate: Number(inv.taxRate) || (subtotal > 0 ? Math.round((totalTax / subtotal) * 100) : 0),
    cgst: resolvedCgst,
    sgst: resolvedSgst,
    igst: resolvedIgst,
    totalTax: Math.round((resolvedCgst + resolvedSgst + resolvedIgst) * 100) / 100,
    invoiceValue: Math.round(total * 100) / 100,
    hsnSac: inv.items?.[0]?.hsnSac || '998314',
    status: inv.status,
  };
};

exports.getGstSummary = async (req, res) => {
  try {
    const { invoices, company } = await loadScopedInvoices(req);
    const rows = invoices.map((inv) => normalizeInvoiceTax(inv, company));
    const summary = rows.reduce(
      (acc, r) => {
        acc.totalInvoices += 1;
        acc.totalTaxable += r.taxableValue;
        acc.totalCgst += r.cgst;
        acc.totalSgst += r.sgst;
        acc.totalIgst += r.igst;
        acc.totalTax += r.totalTax;
        acc.totalValue += r.invoiceValue;
        if (r.category === 'B2B') {
          acc.b2bCount += 1;
          acc.b2bValue += r.invoiceValue;
        } else {
          acc.b2cCount += 1;
          acc.b2cValue += r.invoiceValue;
        }
        return acc;
      },
      {
        totalInvoices: 0,
        b2bCount: 0,
        b2cCount: 0,
        b2bValue: 0,
        b2cValue: 0,
        totalTaxable: 0,
        totalCgst: 0,
        totalSgst: 0,
        totalIgst: 0,
        totalTax: 0,
        totalValue: 0,
      }
    );

    res.json({ success: true, company: { name: company?.name || '', gstin: company?.gstin || '' }, summary, data: rows });
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.downloadGstr1Json = async (req, res) => {
  try {
    const { invoices, company } = await loadScopedInvoices(req);
    const rows = invoices.map((inv) => normalizeInvoiceTax(inv, company));
    const b2b = rows.filter((r) => r.category === 'B2B');
    const b2cs = rows.filter((r) => r.category === 'B2C');

    const payload = {
      gstin: company?.gstin || '',
      fp: `${String(new Date().getMonth() + 1).padStart(2, '0')}${new Date().getFullYear()}`,
      generatedAt: new Date().toISOString(),
      b2b: b2b.map((r) => ({
        ctin: r.buyerGstin,
        inv: [
          {
            inum: r.invoiceNumber,
            idt: new Date(r.issueDate).toLocaleDateString('en-GB').replace(/\//g, '-'),
            val: r.invoiceValue,
            pos: r.placeOfSupply,
            rchrg: 'N',
            itms: [
              {
                num: 1,
                itm_det: {
                  txval: r.taxableValue,
                  rt: r.taxRate,
                  iamt: r.igst,
                  camt: r.cgst,
                  samt: r.sgst,
                  csamt: 0,
                },
              },
            ],
          },
        ],
      })),
      b2cs: b2cs.map((r) => ({
        sply_ty: r.igst > 0 ? 'INTER' : 'INTRA',
        pos: r.placeOfSupply,
        rt: r.taxRate,
        txval: r.taxableValue,
        iamt: r.igst,
        camt: r.cgst,
        samt: r.sgst,
      })),
    };

    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="GSTR1_${new Date().toISOString().slice(0, 10)}.json"`);
    res.send(JSON.stringify(payload, null, 2));
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.downloadGstr1Csv = async (req, res) => {
  try {
    const { invoices, company } = await loadScopedInvoices(req);
    const rows = invoices.map((inv) => normalizeInvoiceTax(inv, company));
    const header = ['Type', 'Invoice No', 'Date', 'Buyer Name', 'Buyer GSTIN', 'POS', 'HSN/SAC', 'Taxable Value', 'GST %', 'CGST', 'SGST', 'IGST', 'Total Tax', 'Invoice Total'];
    const lines = [
      header.map(escapeCsv).join(','),
      ...rows.map((r) =>
        [
          r.category,
          r.invoiceNumber,
          new Date(r.issueDate).toISOString().slice(0, 10),
          r.buyerName,
          r.buyerGstin || 'URP',
          r.placeOfSupply,
          r.hsnSac,
          r.taxableValue.toFixed(2),
          r.taxRate,
          r.cgst.toFixed(2),
          r.sgst.toFixed(2),
          r.igst.toFixed(2),
          r.totalTax.toFixed(2),
          r.invoiceValue.toFixed(2),
        ].map(escapeCsv).join(',')
      ),
    ];

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="GSTR1_Report_${new Date().toISOString().slice(0, 10)}.csv"`);
    res.send(lines.join('\r\n'));
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};

exports.downloadTallyXml = async (req, res) => {
  try {
    const { invoices, company } = await loadScopedInvoices(req);
    const rows = invoices.map((inv) => normalizeInvoiceTax(inv, company));
    const companyName = escapeXml(company?.name || 'Radhix CRM Company');

    const vouchers = rows
      .map((r) => {
        const dt = formatTallyDate(r.issueDate);
        const buyer = escapeXml(r.buyerName);
        return `
        <TALLYMESSAGE xmlns:UDF="TallyUDF">
          <VOUCHER VCHTYPE="Sales" ACTION="Create">
            <DATE>${dt}</DATE>
            <VOUCHERTYPENAME>Sales</VOUCHERTYPENAME>
            <VOUCHERNUMBER>${escapeXml(r.invoiceNumber)}</VOUCHERNUMBER>
            <PARTYLEDGERNAME>${buyer}</PARTYLEDGERNAME>
            <PARTYGSTIN>${escapeXml(r.buyerGstin)}</PARTYGSTIN>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>${buyer}</LEDGERNAME>
              <ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>
              <AMOUNT>-${r.invoiceValue.toFixed(2)}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            <ALLLEDGERENTRIES.LIST>
              <LEDGERNAME>Sales Account</LEDGERNAME>
              <ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE>
              <AMOUNT>${r.taxableValue.toFixed(2)}</AMOUNT>
            </ALLLEDGERENTRIES.LIST>
            ${r.cgst > 0 ? `<ALLLEDGERENTRIES.LIST><LEDGERNAME>Output CGST</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>${r.cgst.toFixed(2)}</AMOUNT></ALLLEDGERENTRIES.LIST>` : ''}
            ${r.sgst > 0 ? `<ALLLEDGERENTRIES.LIST><LEDGERNAME>Output SGST</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>${r.sgst.toFixed(2)}</AMOUNT></ALLLEDGERENTRIES.LIST>` : ''}
            ${r.igst > 0 ? `<ALLLEDGERENTRIES.LIST><LEDGERNAME>Output IGST</LEDGERNAME><ISDEEMEDPOSITIVE>No</ISDEEMEDPOSITIVE><AMOUNT>${r.igst.toFixed(2)}</AMOUNT></ALLLEDGERENTRIES.LIST>` : ''}
          </VOUCHER>
        </TALLYMESSAGE>`;
      })
      .join('\n');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<ENVELOPE>
  <HEADER><TALLYREQUEST>Import Data</TALLYREQUEST></HEADER>
  <BODY>
    <IMPORTDATA>
      <REQUESTDESC>
        <REPORTNAME>Vouchers</REPORTNAME>
        <STATICVARIABLES><SVCURRENTCOMPANY>${companyName}</SVCURRENTCOMPANY></STATICVARIABLES>
      </REQUESTDESC>
      <REQUESTDATA>${vouchers}</REQUESTDATA>
    </IMPORTDATA>
  </BODY>
</ENVELOPE>`;

    res.setHeader('Content-Type', 'application/xml; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="Tally_Sales_Vouchers_${new Date().toISOString().slice(0, 10)}.xml"`);
    res.send(xml);
  } catch (error) {
    res.status(error.statusCode || 500).json({ success: false, message: error.message });
  }
};
