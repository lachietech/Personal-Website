import { Router } from "express";
import multer from "multer";
import mongoose from "mongoose";
import Notice from "../../senior-citz-api/models/notice.js";
import Timetable from "../../senior-citz-api/models/timetable.js";
import { seniorCitzDb } from "../../shared/config/databases.js";
import { rejectUnsafeRequestKeys } from "../../shared/middleware/requestSecurity.js";
import nativeSandgate from "../../senior-citz-api/index.js";

const router = Router();
const text = (value, max) =>
  typeof value === "string" && value.trim().length > 0 && value.length <= max;
const format = (n) => ({
  _id: n._id,
  title: n.title,
  content: n.content,
  postedAt: n.postedAt,
  imageUrl: n.image?.data
    ? `data:${n.image.contentType};base64,${n.image.data.toString("base64")}`
    : null,
});
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024,
    files: 1,
    fields: 2,
    fieldSize: 20000,
    parts: 4,
  },
  fileFilter: (_req, file, done) => {
    if (
      ["image/jpeg", "image/png", "image/webp", "image/gif"].includes(
        file.mimetype,
      )
    )
      return done(null, true);
    const error = new Error("Use a JPEG, PNG, WebP or GIF image");
    error.status = 400;
    done(error);
  },
}).single("image");
router.use((_req, res, next) =>
  seniorCitzDb.readyState === 1
    ? next()
    : res.status(503).json({ error: "Sandgate database is unavailable" }),
);
router.param("id", (req, res, next, id) =>
  mongoose.isObjectIdOrHexString(id)
    ? next()
    : res.status(400).json({ error: "Invalid notice id" }),
);
router.get("/notices", async (_req, res) =>
  res.json((await Notice.find().sort({ postedAt: -1 })).map(format)),
);
router.get("/timetable", async (_req, res) =>
  res.json(await Timetable.getCurrent()),
);
router.post("/auth/register", (req, res, next) =>
  nativeSandgate(req, res, next),
);
async function saveNotice(req, res) {
  if (!text(req.body?.title, 200) || !text(req.body?.content, 20000))
    return res.status(400).json({
      error:
        "A title up to 200 characters and text up to 20,000 characters are required.",
    });
  const update = {
    title: req.body.title.trim(),
    content: req.body.content.trim(),
  };
  if (req.file)
    update.image = { data: req.file.buffer, contentType: req.file.mimetype };
  const notice = req.params.id
    ? await Notice.findByIdAndUpdate(req.params.id, update, {
        new: true,
        runValidators: true,
      })
    : await Notice.create(update);
  if (!notice) return res.status(404).json({ error: "Notice not found" });
  res.status(req.params.id ? 200 : 201).json({ notice: format(notice) });
}
router.post("/notices", upload, rejectUnsafeRequestKeys, saveNotice);
router.put("/notices/:id", upload, rejectUnsafeRequestKeys, saveNotice);
router.delete("/notices/:id", async (req, res) => {
  if (!(await Notice.findByIdAndDelete(req.params.id)))
    return res.status(404).json({ error: "Notice not found" });
  res.json({ ok: true });
});
router.put("/timetable", async (req, res) => {
  const entries = req.body?.entries;
  if (
    !Array.isArray(entries) ||
    !entries.length ||
    entries.length > 31 ||
    entries.some(
      (row) =>
        !row ||
        !text(row.day, 40) ||
        !text(row.hours, 200) ||
        !text(row.activities, 2000),
    )
  )
    return res
      .status(400)
      .json({ error: "Provide 1–31 rows with day, hours and activities." });
  const clean = entries.map(({ day, hours, activities }) => ({
    day: day.trim(),
    hours: hours.trim(),
    activities: activities.trim(),
  }));
  const saved = await Timetable.findOneAndUpdate(
    {},
    { entries: clean, updatedAt: new Date() },
    { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
  );
  res.json({ entries: saved.entries });
});
router.use((error, _req, res, next) => {
  if (error instanceof multer.MulterError)
    return res
      .status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400)
      .json({ error: "Upload one supported image up to 5 MiB." });
  if (error.status === 400)
    return res.status(400).json({ error: error.message });
  next(error);
});
export default router;
