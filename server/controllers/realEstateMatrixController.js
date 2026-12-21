const RealEstateProperty = require('../models/RealEstateProperty');
const { getTenantCompanyId } = require('../utils/tenantHelper');

exports.getInventoryMatrix = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const filter = companyId ? { company: companyId } : {};

    const properties = await RealEstateProperty.find(filter)
      .sort({ tower: 1, floor: -1, unitNumber: 1, title: 1 })
      .limit(400)
      .lean();

    const towerMap = new Map();
    properties.forEach((p) => {
      const towerName = (p.tower || 'Main Tower').trim();
      const floorNum = Number.isFinite(Number(p.floor)) ? Number(p.floor) : 0;
      if (!towerMap.has(towerName)) towerMap.set(towerName, new Map());
      const floors = towerMap.get(towerName);
      if (!floors.has(floorNum)) floors.set(floorNum, []);
      floors.get(floorNum).push({
        _id: p._id,
        title: p.title,
        propertyCode: p.propertyCode || '',
        unitNumber: p.unitNumber || p.propertyCode || p.title.slice(0, 10),
        propertyType: p.propertyType,
        status: p.status,
        price: p.price,
        areaSqft: p.areaSqft,
        carpetAreaSqft: p.carpetAreaSqft || 0,
        bedrooms: p.bedrooms,
        facing: p.facing || '',
        reraId: p.reraId || '',
        city: p.city,
        address: p.address,
        heldByName: p.heldByName || '',
        heldByPhone: p.heldByPhone || '',
        holdExpiresAt: p.holdExpiresAt || null,
        bookingNotes: p.bookingNotes || '',
      });
    });

    const towers = Array.from(towerMap.entries()).map(([name, floorsMap]) => ({
      name,
      floors: Array.from(floorsMap.entries())
        .sort((a, b) => b[0] - a[0])
        .map(([floor, units]) => ({ floor, units })),
    }));

    const summary = {
      total: properties.length,
      available: properties.filter((p) => p.status === 'available').length,
      reserved: properties.filter((p) => p.status === 'reserved').length,
      sold: properties.filter((p) => p.status === 'sold').length,
      rented: properties.filter((p) => p.status === 'rented').length,
      availableValue: Math.round(properties.filter((p) => p.status === 'available').reduce((s, p) => s + (p.price || 0), 0)),
    };

    res.json({ success: true, towers, summary });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.updateMatrixUnit = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const property = await RealEstateProperty.findOne({
      _id: req.params.id,
      ...(companyId ? { company: companyId } : {}),
    });
    if (!property) {
      return res.status(404).json({ success: false, message: 'Unit not found' });
    }

    const { status, heldByName, heldByPhone, holdExpiresAt, bookingNotes, tower, floor, unitNumber, facing, reraId } = req.body || {};
    if (status && ['available', 'reserved', 'sold', 'rented'].includes(status)) {
      property.status = status;
      if (status === 'available') {
        property.heldByName = '';
        property.heldByPhone = '';
        property.holdExpiresAt = null;
      }
    }
    if (heldByName !== undefined) property.heldByName = String(heldByName || '').trim();
    if (heldByPhone !== undefined) property.heldByPhone = String(heldByPhone || '').trim();
    if (holdExpiresAt !== undefined) property.holdExpiresAt = holdExpiresAt ? new Date(holdExpiresAt) : null;
    if (bookingNotes !== undefined) property.bookingNotes = String(bookingNotes || '').trim();
    if (tower !== undefined) property.tower = String(tower || '').trim();
    if (floor !== undefined) property.floor = Number(floor) || 0;
    if (unitNumber !== undefined) property.unitNumber = String(unitNumber || '').trim();
    if (facing !== undefined) property.facing = String(facing || '').trim();
    if (reraId !== undefined) property.reraId = String(reraId || '').trim();

    await property.save();
    res.json({ success: true, unit: property });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};

exports.quickCreateMatrixUnit = async (req, res) => {
  try {
    const companyId = await getTenantCompanyId(req.user);
    const {
      title,
      tower = 'Tower A',
      floor = 1,
      unitNumber = '101',
      propertyType = 'apartment',
      price = 0,
      areaSqft = 0,
      bedrooms = 2,
      facing = 'East',
      city = 'Mumbai',
      address = 'Project Site',
      reraId = '',
    } = req.body || {};

    const cleanCode = `${tower}-${unitNumber}`.replace(/\s+/g, '').toUpperCase().slice(0, 24);
    const unit = await RealEstateProperty.create({
      title: String(title || `${tower} - Flat ${unitNumber}`).trim(),
      propertyCode: `${cleanCode}-${Math.floor(Math.random() * 90 + 10)}`,
      tower: String(tower).trim(),
      floor: Number(floor) || 0,
      unitNumber: String(unitNumber).trim(),
      propertyType,
      listingType: 'sale',
      status: 'available',
      price: Math.max(0, Number(price) || 0),
      areaSqft: Math.max(0, Number(areaSqft) || 0),
      bedrooms: Math.max(0, Number(bedrooms) || 0),
      facing: String(facing || '').trim(),
      reraId: String(reraId || '').trim(),
      city: String(city || 'India').trim(),
      address: String(address || tower).trim(),
      company: companyId || null,
      createdBy: req.user._id,
    });

    res.status(201).json({ success: true, unit });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
};
