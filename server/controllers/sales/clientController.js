const mongoose = require('mongoose');
const Client = require('../../models/Client');
const Deal = require('../../models/Deal');
const Contact = require('../../models/Contact');
const Lead = require('../../models/Lead');
const Proposal = require('../../models/Proposal');
const Quotation = require('../../models/Quotation');
const FollowUp = require('../../models/FollowUp');

const sendError = (res, error) => res.status(error.statusCode || 500).json({
  success: false,
  ...(error.code ? { code: error.code } : {}),
  ...(error.activeDealsCount !== undefined ? { activeDealsCount: error.activeDealsCount } : {}),
  ...(error.blockedClients ? { blockedClients: error.blockedClients } : {}),
  message: error.message,
});

const cleanupClientReferences = async (clientIds) => {
  const ids = Array.isArray(clientIds) ? clientIds : [clientIds];
  if (ids.length === 0) return;

  await Promise.allSettled([
    Deal.updateMany({ client: { $in: ids } }, { $set: { client: null } }),
    Contact.updateMany({ client: { $in: ids } }, { $set: { client: null } }),
    Lead.updateMany({ convertedToClient: { $in: ids } }, { $set: { convertedToClient: null } }),
    Proposal.updateMany({ client: { $in: ids } }, { $set: { client: null } }),
    Quotation.updateMany({ client: { $in: ids } }, { $set: { client: null } }),
    FollowUp.deleteMany({ type: 'client', relatedId: { $in: ids } }),
  ]);
};

const buildQuery = (req) => {
  const { page = 1, limit = 10, search, status } = req.query;
  const query = {};
  if (search) query.$or = [{ name: { $regex: search, $options: 'i' } }, { email: { $regex: search, $options: 'i' } }, { company: { $regex: search, $options: 'i' } }];
  if (status) query.status = status;
  return { query, page: Math.max(1, Number(page)), limit: Math.min(100, Math.max(1, Number(limit))) };
};
exports.getClients = async (req, res) => { try { const { query, page, limit } = buildQuery(req); const [data, total] = await Promise.all([Client.find(query).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(), Client.countDocuments(query)]); res.json({ success: true, data, total, page, pages: Math.ceil(total / limit) }); } catch (e) { sendError(res, e); } };
exports.getClient = async (req, res) => { try { const data = await Client.findById(req.params.id).populate('linkedDeals'); if (!data) return res.status(404).json({ success: false, message: 'Client not found' }); res.json({ success: true, data }); } catch (e) { sendError(res, e); } };
exports.createClient = async (req, res) => { try { const data = await Client.create(req.body); res.status(201).json({ success: true, data }); } catch (e) { sendError(res, e); } };
exports.updateClient = async (req, res) => { try { const data = await Client.findByIdAndUpdate(req.params.id, { ...req.body, updatedAt: new Date() }, { new: true, runValidators: true }); if (!data) return res.status(404).json({ success: false, message: 'Client not found' }); res.json({ success: true, data }); } catch (e) { sendError(res, e); } };
exports.deleteClient = async (req, res) => {
  try {
    const force = req.query.force === 'true' || req.body?.force === true;
    const data = await Client.findById(req.params.id);
    if (!data) return res.status(404).json({ success: false, message: 'Client not found' });

    const activeDeals = await Deal.countDocuments({
      client: data._id,
      status: 'open',
      isDeleted: { $ne: true },
    });

    if (activeDeals > 0 && !force) {
      return res.status(400).json({
        success: false,
        code: 'ACTIVE_DEALS_EXIST',
        activeDealsCount: activeDeals,
        message: `Cannot delete client "${data.name}". There are ${activeDeals} active deal(s) associated with this client.`,
      });
    }

    data._forceDelete = true;
    await data.deleteOne();
    await cleanupClientReferences([data._id]);
    res.json({ success: true, message: 'Client deleted' });
  } catch (e) {
    sendError(res, e);
  }
};

exports.bulkDeleteClients = async (req, res) => {
  try {
    const { clientIds, force = false } = req.body || {};
    if (!Array.isArray(clientIds) || clientIds.length === 0) {
      return res.status(400).json({ success: false, message: 'clientIds array is required' });
    }

    const validIds = [...new Set(clientIds.filter((id) => mongoose.isValidObjectId(id)))];
    if (validIds.length === 0) {
      return res.status(400).json({ success: false, message: 'No valid client IDs provided' });
    }

    const clients = await Client.find({ _id: { $in: validIds } }).select('_id name').lean();
    if (clients.length === 0) {
      return res.status(404).json({ success: false, message: 'No matching clients found' });
    }

    const foundIds = clients.map((c) => c._id);

    if (!force) {
      const openDealsAgg = await Deal.aggregate([
        { $match: { client: { $in: foundIds }, status: 'open', isDeleted: { $ne: true } } },
        { $group: { _id: '$client', count: { $sum: 1 } } },
      ]);

      if (openDealsAgg.length > 0) {
        const countMap = new Map(openDealsAgg.map((row) => [String(row._id), row.count]));
        const blockedClients = clients
          .filter((c) => countMap.has(String(c._id)))
          .map((c) => ({
            _id: c._id,
            name: c.name,
            activeDealsCount: countMap.get(String(c._id)),
          }));

        return res.status(400).json({
          success: false,
          code: 'ACTIVE_DEALS_EXIST',
          blockedClients,
          message: `${blockedClients.length} selected client(s) have active open deals (${blockedClients.map((b) => `${b.name}: ${b.activeDealsCount}`).join(', ')}).`,
        });
      }
    }

    const result = await Client.deleteMany({ _id: { $in: foundIds } });
    await cleanupClientReferences(foundIds);

    res.json({
      success: true,
      deletedCount: result.deletedCount || foundIds.length,
      message: `${result.deletedCount || foundIds.length} client(s) deleted successfully.`,
    });
  } catch (e) {
    sendError(res, e);
  }
};
exports.addContact = async (req, res) => { try { const data = await Client.findByIdAndUpdate(req.params.id, { $push: { contacts: req.body }, updatedAt: new Date() }, { new: true }); if (!data) return res.status(404).json({ success: false, message: 'Client not found' }); res.json({ success: true, data }); } catch (e) { sendError(res, e); } };
exports.addNote = async (req, res) => { try { const data = await Client.findByIdAndUpdate(req.params.id, { $push: { notes: { content: req.body.content, addedBy: req.user._id } }, updatedAt: new Date() }, { new: true }); if (!data) return res.status(404).json({ success: false, message: 'Client not found' }); res.json({ success: true, data }); } catch (e) { sendError(res, e); } };
