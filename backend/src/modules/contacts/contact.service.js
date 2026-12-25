import { Startup } from '../../models/index.js';
import { Contact } from './contact.model.js';
import {
  buildNormalizedContactKey,
  classifyRoleTypeFromDesignation,
  isValidLinkedInProfileUrl,
  isValidPersonName,
  isValidPublicEmail,
} from './contact.discovery.js';

export async function listContacts(query = {}) {
  const { search = '', startupId, roleType = 'all', verificationStatus = 'all', status = 'all' } = query;
  const filter = {};

  if (startupId) filter.startupId = startupId;
  if (roleType !== 'all') filter.roleType = roleType;
  if (verificationStatus !== 'all') filter.verificationStatus = verificationStatus;
  if (status !== 'all') filter.status = status;

  if (search.trim()) {
    const safe = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.$or = [
      { name: { $regex: safe, $options: 'i' } },
      { companyName: { $regex: safe, $options: 'i' } },
      { designation: { $regex: safe, $options: 'i' } },
    ];
  }

  return Contact.find(filter)
    .populate('startupId', 'name latestFundingStage latestFundingAmount hiringStatus')
    .sort({ createdAt: -1 })
    .limit(100);
}

export async function createManualContact(payload = {}) {
  const { startupId, name, designation, roleType, linkedInUrl, publicEmail, sourceUrl, notes, verificationStatus } = payload;
  const startup = await Startup.findById(startupId);
  if (!startup) {
    const err = new Error('Startup not found');
    err.statusCode = 404;
    throw err;
  }

  if (!isValidPersonName(name)) {
    const err = new Error('Enter a valid full name (at least first and last name).');
    err.statusCode = 400;
    throw err;
  }

  if (linkedInUrl && !isValidLinkedInProfileUrl(linkedInUrl)) {
    const err = new Error('LinkedIn URL must be a valid https://linkedin.com/in/... profile URL.');
    err.statusCode = 400;
    throw err;
  }

  if (publicEmail && !isValidPublicEmail(publicEmail)) {
    const err = new Error('Enter a valid professional email address.');
    err.statusCode = 400;
    throw err;
  }

  const normalizedContactKey = buildNormalizedContactKey(startup._id, name);
  const existing = await Contact.findOne({ normalizedContactKey });
  if (existing) {
    const err = new Error('This contact already exists for this startup.');
    err.statusCode = 409;
    throw err;
  }

  return Contact.create({
    startupId: startup._id,
    companyName: startup.name,
    name: name.trim(),
    normalizedContactKey,
    designation: designation ? String(designation).trim() : null,
    roleType: roleType || classifyRoleTypeFromDesignation(designation),
    linkedInUrl: linkedInUrl ? linkedInUrl.trim() : null,
    publicEmail: publicEmail ? publicEmail.trim().toLowerCase() : null,
    sourceUrl: sourceUrl ? String(sourceUrl).trim() : null,
    sourceName: 'Manual Entry',
    sourceType: 'manual',
    verificationStatus: verificationStatus || 'Verified',
    confidenceScore: 100,
    notes: String(notes || '').trim(),
  });
}

export async function updateContact(id, payload = {}) {
  const contact = await Contact.findById(id);
  if (!contact) {
    const err = new Error('Contact not found');
    err.statusCode = 404;
    throw err;
  }

  if (payload.designation !== undefined) contact.designation = payload.designation ? String(payload.designation).trim() : null;
  if (payload.roleType !== undefined) contact.roleType = payload.roleType;
  if (payload.verificationStatus !== undefined) contact.verificationStatus = payload.verificationStatus;
  if (payload.status !== undefined) contact.status = payload.status;
  if (payload.notes !== undefined) contact.notes = String(payload.notes || '').trim();

  if (payload.linkedInUrl !== undefined) {
    if (!payload.linkedInUrl) contact.linkedInUrl = null;
    else if (isValidLinkedInProfileUrl(payload.linkedInUrl)) contact.linkedInUrl = payload.linkedInUrl.trim();
    else {
      const err = new Error('Invalid LinkedIn profile URL (must be linkedin.com/in/...)');
      err.statusCode = 400;
      throw err;
    }
  }

  if (payload.publicEmail !== undefined) {
    if (!payload.publicEmail) contact.publicEmail = null;
    else if (isValidPublicEmail(payload.publicEmail)) contact.publicEmail = payload.publicEmail.trim().toLowerCase();
    else {
      const err = new Error('Invalid professional email address');
      err.statusCode = 400;
      throw err;
    }
  }

  await contact.save();
  return contact;
}

export async function deleteContact(id) {
  const deleted = await Contact.findByIdAndDelete(id);
  if (!deleted) {
    const err = new Error('Contact not found');
    err.statusCode = 404;
    throw err;
  }
  return deleted;
}
