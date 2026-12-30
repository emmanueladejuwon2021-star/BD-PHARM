const Conversation = require('../models/Conversation');
const Message = require('../models/Message');
const User = require('../models/User');
const Follow = require('../models/Follow');
const { getTursoClient } = require('../config/turso');

const MAX_ATTACHMENT_CHARS = 3_800_000; // ~2.8MB binary safely under serverless limit
const ALLOWED_WALLPAPER_THEMES = ['default', 'emerald', 'midnight', 'ocean', 'sunset', 'lavender', 'paper'];

function isStaffUser(user) {
  return Boolean(user && (user.isSuperAdmin || ['admin', 'moderator'].includes(user.role)));
}

function isMutuallyBlocked(userA, userB) {
  const aId = String(userA?._id || userA?.id || '');
  const bId = String(userB?._id || userB?.id || '');
  const aBlocked = Array.isArray(userA?.blockedUsers) ? userA.blockedUsers.map(String) : [];
  const bBlocked = Array.isArray(userB?.blockedUsers) ? userB.blockedUsers.map(String) : [];
  return aBlocked.includes(bId) || bBlocked.includes(aId);
}

async function checkAllowDMs(sender, recipient) {
  if (isStaffUser(sender)) return { allowed: true };
  const allowDMs = recipient?.privacy?.allowDMs || 'everyone';
  if (allowDMs === 'nobody') {
    return {
      allowed: false,
      message: `${recipient.fullName} has turned off direct messages in their privacy settings.`
    };
  }
  if (allowDMs === 'followers') {
    const peerFollowsMe = await Follow.exists({
      follower: String(recipient._id),
      following: String(sender._id)
    });
    if (!peerFollowsMe) {
      return {
        allowed: false,
        message: `${recipient.fullName} only accepts messages from people they follow.`
      };
    }
  }
  return { allowed: true };
}

function sanitizeAttachment(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const url = typeof raw.url === 'string' ? raw.url.trim() : '';
  if (!url || url.length > MAX_ATTACHMENT_CHARS) return null;

  const isHttps = /^https:\/\//i.test(url) && !/["'()\\\s]/.test(url);
  const isImageData = /^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(url);
  const isVideoData = /^data:video\/(mp4|webm|quicktime);base64,[A-Za-z0-9+/=]+$/i.test(url);
  const isFileData = /^data:(application\/pdf|application\/msword|application\/vnd\.openxmlformats-officedocument\.[a-z.]+|application\/vnd\.ms-[a-z]+|text\/plain);base64,[A-Za-z0-9+/=]+$/i.test(url);

  if (!isHttps && !isImageData && !isVideoData && !isFileData) return null;

  let kind = 'file';
  if (isImageData || (!isVideoData && !isFileData && raw.kind === 'image')) kind = 'image';
  else if (isVideoData || (!isImageData && !isFileData && raw.kind === 'video')) kind = 'video';

  return {
    kind,
    url,
    name: typeof raw.name === 'string' ? raw.name.trim().slice(0, 120) : kind,
    mimeType: typeof raw.mimeType === 'string' ? raw.mimeType.trim().slice(0, 80) : '',
    size: typeof raw.size === 'number' && Number.isFinite(raw.size) && raw.size >= 0 ? raw.size : null
  };
}

function buildConversationKey(idA, idB) {
  return [String(idA), String(idB)].sort().join(':');
}

function canExposeReadReceipts(viewer, peer) {
  const viewerAllows = viewer?.privacy?.showReadReceipts !== false;
  const peerAllows = peer?.privacy?.showReadReceipts !== false;
  return viewerAllows && peerAllows;
}

function formatMessageForViewer(msg, viewer, peer) {
  const obj = typeof msg.toObject === 'function' ? msg.toObject() : { ...msg };
  const allowReceipts = canExposeReadReceipts(viewer, peer);
  const isUnsent = Boolean(obj.isDeletedForEveryone);
  return {
    _id: obj._id,
    conversation: obj.conversation,
    sender: String(obj.sender),
    recipient: String(obj.recipient),
    text: isUnsent ? '' : obj.text || '',
    attachment: isUnsent ? null : obj.attachment || null,
    isDeletedForEveryone: isUnsent,
    isEdited: isUnsent ? false : Boolean(obj.isEdited),
    editedAt: isUnsent ? null : obj.editedAt || null,
    createdAt: obj.createdAt,
    deliveredAt: obj.deliveredAt || obj.createdAt || null,
    readAt: allowReceipts ? obj.readAt || null : null
  };
}

/**
 * List current user's conversations with peer online status & unread counts
 * GET /api/messages/conversations
 */
async function listConversations(req, res, next) {
  try {
    const meId = String(req.user._id);
    const allConvs = await Conversation.find({ participants: meId }).sort({ lastMessageAt: -1 });

    const visibleConvs = allConvs.filter((c) => {
      const hidden = Array.isArray(c.hiddenFor) ? c.hiddenFor.map(String) : [];
      return !hidden.includes(meId);
    });

    const results = [];
    for (const conv of visibleConvs) {
      const peerId = (conv.participants || []).map(String).find((id) => id !== meId);
      if (!peerId) continue;
      const peer = await User.findById(peerId);
      if (!peer) continue;

      const clearedAtStr = conv.clearedAt?.[meId] || null;
      const clearedAtMs = clearedAtStr ? new Date(clearedAtStr).getTime() : 0;

      const messages = await Message.find({ conversation: conv._id, recipient: meId });
      let unreadCount = 0;
      const toMarkDelivered = [];
      for (const m of messages) {
        const deletedFor = Array.isArray(m.deletedFor) ? m.deletedFor.map(String) : [];
        if (deletedFor.includes(meId) || m.isDeletedForEveryone) continue;
        const mMs = new Date(m.createdAt).getTime();
        if (clearedAtMs && mMs <= clearedAtMs) continue;
        if (!m.deliveredAt) toMarkDelivered.push(m._id);
        if (!m.readAt) unreadCount += 1;
      }

      if (toMarkDelivered.length > 0) {
        await Message.updateMany(
          { _id: { $in: toMarkDelivered } },
          { $set: { deliveredAt: new Date() } }
        ).catch(() => {});
      }

      const wallpaper = conv.wallpapers?.[meId] || { type: 'theme', value: 'default' };
      results.push({
        _id: conv._id,
        peer: peer.toPublicProfile(),
        lastMessageText: conv.lastMessageText || '',
        lastMessageKind: conv.lastMessageKind || 'text',
        lastMessageSender: conv.lastMessageSender ? String(conv.lastMessageSender) : null,
        lastMessageAt: conv.lastMessageAt || conv.updatedAt || conv.createdAt,
        unreadCount,
        wallpaper
      });
    }

    return res.status(200).json({ success: true, conversations: results });
  } catch (error) {
    next(error);
  }
}

/**
 * Total unread DM count for navbar badge
 * GET /api/messages/unread-count
 */
async function getUnreadMessagesCount(req, res, next) {
  try {
    const meId = String(req.user._id);
    const [convs, messages] = await Promise.all([
      Conversation.find({ participants: meId }),
      Message.find({ recipient: meId })
    ]);
    const convById = new Map();
    for (const c of convs) {
      convById.set(String(c._id), c);
    }
    let count = 0;
    for (const m of messages) {
      if (m.isDeletedForEveryone) continue;
      const deletedFor = Array.isArray(m.deletedFor) ? m.deletedFor.map(String) : [];
      if (deletedFor.includes(meId)) continue;
      if (m.readAt) continue;

      const conv = convById.get(String(m.conversation));
      if (!conv) continue;
      const hidden = Array.isArray(conv.hiddenFor) ? conv.hiddenFor.map(String) : [];
      if (hidden.includes(meId)) continue;
      const clearedAtStr = conv.clearedAt?.[meId] || null;
      if (clearedAtStr) {
        const clearedAtMs = new Date(clearedAtStr).getTime();
        const msgMs = new Date(m.createdAt).getTime();
        if (clearedAtMs && msgMs <= clearedAtMs) continue;
      }
      count += 1;
    }
    return res.status(200).json({ success: true, unreadCount: count });
  } catch (error) {
    next(error);
  }
}

/**
 * Start or fetch a 1-on-1 DM conversation (respects recipient allowDMs privacy!)
 * POST /api/messages/conversations
 */
async function getOrCreateConversation(req, res, next) {
  try {
    const me = req.user;
    const meId = String(me._id);
    const recipientId = String(req.body?.recipientId || '').trim();

    if (!recipientId || recipientId === meId) {
      return res.status(400).json({
        success: false,
        message: 'Please select another verified student to start a chat.'
      });
    }

    const peer = await User.findById(recipientId);
    if (!peer || peer.isSuspended || peer.isDeleted) {
      return res.status(404).json({
        success: false,
        message: 'That student account is unavailable for messaging.'
      });
    }

    if (!isStaffUser(peer) && peer.verificationStatus !== 'verified') {
      return res.status(403).json({
        success: false,
        message: 'You can only message verified UNILAG Pharmacy students.'
      });
    }

    if (isMutuallyBlocked(me, peer)) {
      return res.status(403).json({
        success: false,
        message: 'Direct messaging is unavailable between these accounts.'
      });
    }

    const dmKey = buildConversationKey(meId, recipientId);
    let conv = await Conversation.findOne({ dmKey });

    if (!conv) {
      const dmCheck = await checkAllowDMs(me, peer);
      if (!dmCheck.allowed) {
        return res.status(403).json({ success: false, message: dmCheck.message });
      }

      try {
        conv = await Conversation.create({
          dmKey,
          participants: [meId, recipientId],
          hiddenFor: [],
          clearedAt: {},
          wallpapers: {},
          lastMessageText: '',
          lastMessageKind: 'text',
          lastMessageSender: null,
          lastMessageAt: new Date()
        });
      } catch (createErr) {
        const errMsg = String(createErr?.message || '');
        const errCode = String(createErr?.code || '').toUpperCase();
        if (/UNIQUE constraint failed/i.test(errMsg) || errCode.includes('SQLITE_CONSTRAINT')) {
          conv = await Conversation.findOne({ dmKey });
        }
        if (!conv) throw createErr;
      }
    } else if (Array.isArray(conv.hiddenFor) && conv.hiddenFor.map(String).includes(meId)) {
      const dmCheck = await checkAllowDMs(me, peer);
      if (!dmCheck.allowed) {
        return res.status(403).json({ success: false, message: dmCheck.message });
      }
      const nextHidden = conv.hiddenFor.map(String).filter((id) => id !== meId);
      const nowIso = new Date().toISOString();
      await getTursoClient().execute({
        sql: `UPDATE conversations SET data = json_set(data, '$.hiddenFor', json(?)), updated_at = ? WHERE id = ?`,
        args: [JSON.stringify(nextHidden), nowIso, String(conv._id)]
      });
      conv.hiddenFor = nextHidden;
    }

    return res.status(200).json({
      success: true,
      conversation: {
        _id: conv._id,
        peer: peer.toPublicProfile(),
        lastMessageText: conv.lastMessageText || '',
        lastMessageAt: conv.lastMessageAt || conv.createdAt,
        wallpaper: conv.wallpapers?.[meId] || { type: 'theme', value: 'default' }
      }
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Fetch messages in a conversation & mark incoming as delivered + read
 * GET /api/messages/conversations/:id/messages?limit=50&before=<ISO>
 */
async function getMessages(req, res, next) {
  try {
    const me = req.user;
    const meId = String(me._id);
    const { id } = req.params;
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 50, 1), 100);
    const beforeMs = req.query.before ? new Date(String(req.query.before)).getTime() : NaN;

    const conv = await Conversation.findById(id);
    if (!conv || !(conv.participants || []).map(String).includes(meId)) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }

    const peerId = conv.participants.map(String).find((pid) => pid !== meId);
    const peer = await User.findById(peerId);
    if (!peer) {
      return res.status(404).json({ success: false, message: 'Participant not found.' });
    }

    const clearedAtStr = conv.clearedAt?.[meId] || null;
    const clearedAtMs = clearedAtStr ? new Date(clearedAtStr).getTime() : 0;

    const allMsgs = await Message.find({ conversation: id }).sort({ createdAt: 1 });
    const filtered = [];
    for (const msg of allMsgs) {
      const deletedFor = Array.isArray(msg.deletedFor) ? msg.deletedFor.map(String) : [];
      if (deletedFor.includes(meId)) continue;
      const msgMs = new Date(msg.createdAt).getTime();
      if (clearedAtMs && msgMs <= clearedAtMs) continue;
      if (Number.isFinite(beforeMs) && msgMs >= beforeMs) continue;
      filtered.push(msg);
    }

    const hasMore = filtered.length > limit;
    const pageMsgs = hasMore ? filtered.slice(filtered.length - limit) : filtered;
    const nextCursor = hasMore && pageMsgs[0]?.createdAt ? new Date(pageMsgs[0].createdAt).toISOString() : null;

    const now = new Date();
    const toMarkRead = [];
    const visible = [];
    for (const msg of pageMsgs) {
      if (String(msg.recipient) === meId && !msg.readAt) {
        toMarkRead.push(msg._id);
        msg.deliveredAt = msg.deliveredAt || now;
        msg.readAt = now;
      }
      visible.push(formatMessageForViewer(msg, me, peer));
    }

    if (toMarkRead.length > 0) {
      await Message.updateMany(
        { _id: { $in: toMarkRead } },
        { $set: { deliveredAt: now, readAt: now } }
      ).catch(() => {});
    }

    const blockedBetween = isMutuallyBlocked(me, peer);
    const peerTypingAt = !blockedBetween && conv.typing?.[peerId] ? new Date(conv.typing[peerId]).getTime() : 0;
    const peerTyping = Boolean(peerTypingAt && Date.now() - peerTypingAt < 7000);

    return res.status(200).json({
      success: true,
      peer: peer.toPublicProfile(),
      peerTyping,
      wallpaper: conv.wallpapers?.[meId] || { type: 'theme', value: 'default' },
      messages: visible,
      hasMore,
      nextCursor
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Send text, photo, video, or file message
 * POST /api/messages/conversations/:id/messages
 */
async function sendMessage(req, res, next) {
  try {
    const me = req.user;
    const meId = String(me._id);
    const { id } = req.params;
    const text = typeof req.body?.text === 'string' ? req.body.text.trim().slice(0, 4000) : '';
    const attachment = sanitizeAttachment(req.body?.attachment);

    if (!text && !attachment) {
      return res.status(400).json({
        success: false,
        message: 'Type a message or attach a valid photo, video, or file.'
      });
    }

    const conv = await Conversation.findById(id);
    if (!conv || !(conv.participants || []).map(String).includes(meId)) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }

    const peerId = conv.participants.map(String).find((pid) => pid !== meId);
    const peer = await User.findById(peerId);
    if (!peer || peer.isSuspended || peer.isDeleted) {
      return res.status(404).json({ success: false, message: 'Recipient is unavailable.' });
    }

    if (isMutuallyBlocked(me, peer)) {
      return res.status(403).json({
        success: false,
        message: 'You cannot send messages because one of you has blocked the other.'
      });
    }

    const dmCheck = await checkAllowDMs(me, peer);
    if (!dmCheck.allowed) {
      return res.status(403).json({ success: false, message: dmCheck.message });
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const message = await Message.create({
      conversation: conv._id,
      sender: meId,
      recipient: peerId,
      text,
      attachment,
      deliveredAt: now,
      readAt: null,
      deletedFor: [],
      isDeletedForEveryone: false
    });

    const lastMessageText = text || (attachment ? `Sent ${attachment.kind === 'image' ? 'a photo' : attachment.kind === 'video' ? 'a video' : attachment.name || 'a file'}` : '');
    const lastMessageKind = attachment ? attachment.kind : 'text';

    // Targeted SQL update so concurrent wallpaper/typing/clearedAt writes are never overwritten
    await getTursoClient().execute({
      sql: `UPDATE conversations
            SET data = json_set(data, '$.hiddenFor', json('[]'), '$.lastMessageText', ?, '$.lastMessageKind', ?, '$.lastMessageSender', ?, '$.lastMessageAt', ?),
                updated_at = ?
            WHERE id = ?`,
      args: [lastMessageText, lastMessageKind, meId, nowIso, nowIso, String(conv._id)]
    });

    // Send outside-app Web Push notification to recipient (bounded await for serverless reliability)
    try {
      const { sendPushToUser, awaitPushSafely } = require('../services/pushService');
      const preview = lastMessageText.length > 110
        ? `${lastMessageText.slice(0, 107)}...`
        : lastMessageText;
      await awaitPushSafely(
        sendPushToUser(peerId, {
          title: `New message from ${me.fullName || 'a student'}`,
          body: preview || 'Open BD-Pharm to view this message.',
          url: '/#messages',
          tag: `bdpharm-dm-${conv._id}`
        })
      );
    } catch {
      // Non-blocking
    }

    return res.status(201).json({
      success: true,
      message: formatMessageForViewer(message, me, peer)
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Set custom chat wallpaper (built-in theme or safe image) for current user
 * PATCH /api/messages/conversations/:id/wallpaper
 */
async function updateWallpaper(req, res, next) {
  try {
    const meId = String(req.user._id);
    const { id } = req.params;
    const type = req.body?.type === 'image' ? 'image' : 'theme';
    const rawValue = typeof req.body?.value === 'string' ? req.body.value.trim() : 'default';

    if (type === 'theme' && !ALLOWED_WALLPAPER_THEMES.includes(rawValue)) {
      return res.status(400).json({ success: false, message: 'Invalid wallpaper theme.' });
    }
    if (type === 'image') {
      const isDataImg = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(rawValue);
      let isHttpsImg = false;
      if (!isDataImg && /^https:\/\//i.test(rawValue) && !/["'()\\\s]/.test(rawValue)) {
        try {
          isHttpsImg = new URL(rawValue).protocol === 'https:';
        } catch {
          isHttpsImg = false;
        }
      }
      if ((!isDataImg && !isHttpsImg) || rawValue.length > 2_500_000) {
        return res.status(400).json({ success: false, message: 'Wallpaper image must be a valid HTTPS URL or a JPG, PNG, or WebP under 1.8 MB.' });
      }
    }

    const conv = await Conversation.findById(id);
    if (!conv || !(conv.participants || []).map(String).includes(meId)) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }

    const wallpaper = { type, value: rawValue };
    const nowIso = new Date().toISOString();
    const safeKey = `$.wallpapers."${meId.replace(/"/g, '')}"`;
    await getTursoClient().execute({
      sql: `UPDATE conversations
            SET data = CASE
              WHEN json_type(data, '$.wallpapers') = 'object' THEN json_set(data, ?, json(?))
              ELSE json_set(data, '$.wallpapers', json_object(?, json(?)))
            END,
            updated_at = ?
            WHERE id = ?`,
      args: [safeKey, JSON.stringify(wallpaper), meId, JSON.stringify(wallpaper), nowIso, String(conv._id)]
    });

    return res.status(200).json({
      success: true,
      wallpaper
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete a single message (for me, or unsend for everyone if sender)
 * DELETE /api/messages/:messageId?scope=everyone|me
 */
async function deleteMessage(req, res, next) {
  try {
    const meId = String(req.user._id);
    const { messageId } = req.params;
    const scope = req.query.scope === 'everyone' ? 'everyone' : 'me';

    const msg = await Message.findById(messageId);
    if (!msg) return res.status(404).json({ success: false, message: 'Message not found.' });
    if (String(msg.sender) !== meId && String(msg.recipient) !== meId) {
      return res.status(403).json({ success: false, message: 'Not authorized to delete this message.' });
    }

    if (scope === 'everyone') {
      if (String(msg.sender) !== meId) {
        return res.status(403).json({ success: false, message: 'Only the sender can unsend a message for everyone.' });
      }
      msg.isDeletedForEveryone = true;
      msg.text = '';
      msg.attachment = null;
      msg.isEdited = false;
      msg.editedAt = null;
      await msg.save();

      const conv = await Conversation.findById(msg.conversation);
      if (conv) {
        const latest = await Message.find({ conversation: conv._id }).sort({ createdAt: -1 }).limit(1);
        if (latest[0] && String(latest[0]._id) === String(msg._id)) {
          const nowIso = new Date().toISOString();
          await getTursoClient().execute({
            sql: `UPDATE conversations SET data = json_set(data, '$.lastMessageText', ?, '$.lastMessageKind', ?), updated_at = ? WHERE id = ?`,
            args: ['Message unsent', 'text', nowIso, String(conv._id)]
          });
        }
      }
    } else {
      const nowIso = new Date().toISOString();
      await getTursoClient().execute({
        sql: `UPDATE messages
              SET data = CASE
                WHEN json_type(data, '$.deletedFor') = 'array' THEN json_insert(data, '$.deletedFor[#]', ?)
                ELSE json_set(data, '$.deletedFor', json_array(?))
              END,
              updated_at = ?
              WHERE id = ?
                AND NOT EXISTS (
                  SELECT 1 FROM json_each(COALESCE(json_extract(data, '$.deletedFor'), '[]'))
                  WHERE value = ?
                )`,
        args: [meId, meId, nowIso, String(msg._id), meId]
      });
    }

    return res.status(200).json({ success: true, scope });
  } catch (error) {
    next(error);
  }
}

/**
 * Delete / clear a conversation for the current user
 * DELETE /api/messages/conversations/:id
 */
async function deleteConversation(req, res, next) {
  try {
    const meId = String(req.user._id);
    const { id } = req.params;

    const conv = await Conversation.findById(id);
    if (!conv || !(conv.participants || []).map(String).includes(meId)) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }

    const hidden = new Set((conv.hiddenFor || []).map(String));
    hidden.add(meId);
    const nowIso = new Date().toISOString();
    const safeClearedKey = `$.clearedAt."${meId.replace(/"/g, '')}"`;
    await getTursoClient().execute({
      sql: `UPDATE conversations
            SET data = CASE
              WHEN json_type(data, '$.clearedAt') = 'object' THEN json_set(data, '$.hiddenFor', json(?), ?, ?)
              ELSE json_set(data, '$.hiddenFor', json(?), '$.clearedAt', json_object(?, ?))
            END,
            updated_at = ?
            WHERE id = ?`,
      args: [JSON.stringify(Array.from(hidden)), safeClearedKey, nowIso, JSON.stringify(Array.from(hidden)), meId, nowIso, nowIso, String(conv._id)]
    });

    return res.status(200).json({
      success: true,
      message: 'Conversation deleted from your inbox.'
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Edit own text message
 * PATCH /api/messages/:messageId
 */
async function editMessage(req, res, next) {
  try {
    const me = req.user;
    const meId = String(me._id);
    const { messageId } = req.params;
    const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';

    if (!text) {
      return res.status(400).json({ success: false, message: 'Message text cannot be empty.' });
    }
    if (text.length > 4000) {
      return res.status(400).json({ success: false, message: 'Message cannot exceed 4000 characters.' });
    }

    const msg = await Message.findById(messageId);
    if (!msg) {
      return res.status(404).json({ success: false, message: 'Message not found.' });
    }
    if (String(msg.sender) !== meId) {
      return res.status(403).json({ success: false, message: 'You can only edit your own messages.' });
    }
    if (msg.isDeletedForEveryone) {
      return res.status(400).json({ success: false, message: 'Cannot edit a deleted message.' });
    }

    const peer = await User.findById(msg.recipient);
    if (peer && isMutuallyBlocked(me, peer)) {
      return res.status(403).json({
        success: false,
        message: 'You cannot edit messages in a blocked conversation.'
      });
    }

    msg.text = text;
    msg.isEdited = true;
    msg.editedAt = new Date();
    await msg.save();

    const conv = await Conversation.findById(msg.conversation);
    if (conv) {
      const latest = await Message.find({ conversation: conv._id }).sort({ createdAt: -1 }).limit(1);
      if (latest[0] && String(latest[0]._id) === String(msg._id)) {
        const nowIso = new Date().toISOString();
        await getTursoClient().execute({
          sql: `UPDATE conversations SET data = json_set(data, '$.lastMessageText', ?), updated_at = ? WHERE id = ?`,
          args: [text.slice(0, 120), nowIso, String(conv._id)]
        });
      }
    }

    return res.status(200).json({
      success: true,
      message: formatMessageForViewer(msg, me, peer)
    });
  } catch (error) {
    next(error);
  }
}

/**
 * Ping typing status for a conversation (stored briefly on conv.typing)
 * POST /api/messages/conversations/:id/typing
 */
async function setTyping(req, res, next) {
  try {
    const me = req.user;
    const meId = String(me._id);
    const { id } = req.params;
    const conv = await Conversation.findById(id);
    if (!conv || !(conv.participants || []).map(String).includes(meId)) {
      return res.status(404).json({ success: false, message: 'Conversation not found.' });
    }
    const peerId = conv.participants.map(String).find((pid) => pid !== meId);
    const peer = peerId ? await User.findById(peerId) : null;
    if (peer && isMutuallyBlocked(me, peer)) {
      return res.status(200).json({ success: true });
    }

    const nowIso = new Date().toISOString();
    const typingValue = req.body?.isTyping === false ? null : nowIso;
    const safeTypingKey = `$.typing."${meId.replace(/"/g, '')}"`;
    await getTursoClient().execute({
      sql: `UPDATE conversations
            SET data = CASE
              WHEN json_type(data, '$.typing') = 'object' THEN json_set(data, ?, ?)
              ELSE json_set(data, '$.typing', json_object(?, ?))
            END,
            updated_at = ?
            WHERE id = ?`,
      args: [safeTypingKey, typingValue, meId, typingValue, nowIso, String(conv._id)]
    });
    return res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
}

module.exports = {
  listConversations,
  getUnreadMessagesCount,
  getOrCreateConversation,
  getMessages,
  sendMessage,
  editMessage,
  setTyping,
  updateWallpaper,
  deleteMessage,
  deleteConversation
};
