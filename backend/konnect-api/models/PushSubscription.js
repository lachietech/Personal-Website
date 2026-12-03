import mongoose from "mongoose";
import { clientPortalDb } from "../../shared/config/databases.js";

const schema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PortalUser",
      required: true,
      index: true,
    },
    endpoint: { type: String, required: true, unique: true, maxlength: 2048 },
    keys: {
      p256dh: { type: String, required: true },
      auth: { type: String, required: true },
    },
    vapidPublicKey: { type: String, required: true },
  },
  { timestamps: true, collection: "konnect_push_subscriptions" },
);

export default clientPortalDb.model("KonnectPushSubscription", schema);
