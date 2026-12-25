import { discoverContactsForStartup } from './contact.discovery.js';
import {
  createManualContact,
  deleteContact,
  listContacts,
  updateContact,
} from './contact.service.js';

export async function handleListContacts(req, res, next) {
  try {
    const items = await listContacts(req.query);
    res.json({ ok: true, items });
  } catch (error) {
    next(error);
  }
}

export async function handleCreateContact(req, res, next) {
  try {
    const contact = await createManualContact(req.body || {});
    res.status(201).json({ ok: true, contact });
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateContact(req, res, next) {
  try {
    const contact = await updateContact(req.params.id, req.body || {});
    res.json({ ok: true, contact });
  } catch (error) {
    next(error);
  }
}

export async function handleDeleteContact(req, res, next) {
  try {
    await deleteContact(req.params.id);
    res.json({ ok: true, deletedId: req.params.id });
  } catch (error) {
    next(error);
  }
}

export async function handleDiscoverStartupContacts(req, res, next) {
  try {
    const stats = await discoverContactsForStartup(req.params.startupId);
    res.json({ ok: true, ...stats });
  } catch (error) {
    if (error.message === 'Startup not found') {
      return res.status(404).json({ ok: false, error: 'Startup not found' });
    }
    next(error);
  }
}
