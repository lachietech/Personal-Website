import mongoose from "mongoose";
import { sendNotification } from "web-push";
import Subscription from "../models/PushSubscription.js";
import User from "../../main-api/models/User.js";
import { pushConfiguration, pushSubscription } from "../utils/push.js";

export const pushClient = { sendNotification };

export async function sendPush(
  subscription,
  payload,
  config = pushConfiguration(),
) {
  // Revalidate persisted endpoints before making outbound requests.
  const target = pushSubscription(subscription);
  try {
    await pushClient.sendNotification(target, JSON.stringify(payload), {
      vapidDetails: config.vapidDetails,
      TTL: 3600,
      timeout: 5000,
      urgency: "normal",
    });
    return true;
  } catch (error) {
    if ([404, 410].includes(error.statusCode)) {
      await Subscription.deleteOne({
        _id: subscription._id,
        updatedAt: subscription.updatedAt,
      });
      return false;
    }
    // Do not log endpoints, encryption keys or provider response bodies.
    throw new Error(
      `Push provider request failed (${error.statusCode || "network error"})`,
    );
  }
}

export async function notifyNewMessage(message) {
  const config = pushConfiguration();
  if (!config.enabled) return;
  const users = await User.find({
    _id: mongoose.trusted({
      $in: message.recipients.map(({ userId }) => userId),
    }),
    active: true,
  })
    .select("_id")
    .lean();
  const subscriptions = await Subscription.find({
    userId: mongoose.trusted({ $in: users.map(({ _id }) => _id) }),
    vapidPublicKey: config.publicKey,
  }).lean();
  const payload = {
    title: "New Konnect message",
    body: "A new enquiry has arrived in your mailbox.",
    tag: `konnect-${message._id}`,
    url: `/clientportal/konnect?message=${message._id}`,
  };
  // Bound outbound concurrency; one expired or unavailable device must not
  // prevent delivery to the remaining devices and recipients.
  for (let offset = 0; offset < subscriptions.length; offset += 10) {
    const results = await Promise.allSettled(
      subscriptions
        .slice(offset, offset + 10)
        .map((item) => sendPush(item, payload, config)),
    );
    if (results.some(({ status }) => status === "rejected"))
      console.warn("Some Konnect push notifications could not be delivered.");
  }
}
