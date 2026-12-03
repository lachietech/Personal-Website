import mongoose from "mongoose";
import { clientPortalDb } from "../../shared/config/databases.js";

const schema = new mongoose.Schema(
  {
    clientId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "PortalClient",
      required: true,
      index: true,
    },
    // Each module is bound to one existing site's data, never shared between clients.
    moduleKey: { type: String, required: true, unique: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    websiteUrl: { type: String, default: "", maxlength: 2048 },
    enabled: { type: Boolean, default: true },
  },
  { timestamps: true, collection: "client_admin_apps" },
);

export default clientPortalDb.model("ClientAdminApp", schema);
