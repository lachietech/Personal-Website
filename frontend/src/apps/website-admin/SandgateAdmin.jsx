import { useEffect, useRef, useState } from "react";
import { appRequest } from "./api.js";

export function SandgateAdmin({ app }) {
  const [notices, setNotices] = useState([]);
  const [entries, setEntries] = useState([]);
  const [editing, setEditing] = useState(null);
  const [version, setVersion] = useState(0);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [image, setImage] = useState(null);
  const [preview, setPreview] = useState("");
  const loadedTimetable = useRef(null);
  useEffect(() => {
    if (!image) {
      setPreview("");
      return;
    }
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    Promise.all([
      appRequest(app.id, "/notices"),
      loadedTimetable.current === app.id
        ? Promise.resolve(null)
        : appRequest(app.id, "/timetable"),
    ])
      .then(([posts, timetable]) => {
        if (active) {
          setNotices(posts);
          if (timetable !== null) {
            setEntries(timetable);
            loadedTimetable.current = app.id;
          }
        }
      })
      .catch((failure) => {
        if (active) setError(failure.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [app.id, version]);
  async function act(work, success) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await work();
      setMessage(success);
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  }
  if (loading) return <p role="status">Loading notices and timetable...</p>;
  return (
    <div className="website-admin-content">
      {error && (
        <div className="notice warning" role="alert">
          {error}
          <button
            type="button"
            className="text-button"
            onClick={() => setVersion((value) => value + 1)}
          >
            Reload
          </button>
        </div>
      )}
      {message && (
        <p className="form-message success" role="status">
          {message}
        </p>
      )}
      <div className="website-admin-columns">
        <section className="invoice-panel">
          <h2>{editing ? "Edit notice" : "Post a notice"}</h2>
          <form
            key={editing?._id || "new"}
            className="stack-form"
            onSubmit={(event) => {
              event.preventDefault();
              const form = event.currentTarget;
              const data = new FormData(form);
              const file = data.get("image");
              if (!file?.size) data.delete("image");
              if (
                file?.size &&
                (file.size > 5 * 1024 * 1024 ||
                  ![
                    "image/jpeg",
                    "image/png",
                    "image/webp",
                    "image/gif",
                  ].includes(file.type))
              ) {
                setError("Choose a JPEG, PNG, GIF or WebP image up to 5 MiB.");
                return;
              }
              act(async () => {
                await appRequest(
                  app.id,
                  `/notices${editing ? `/${editing._id}` : ""}`,
                  { method: editing ? "PUT" : "POST", body: data },
                );
                setEditing(null);
                setImage(null);
                form.reset();
                setVersion((value) => value + 1);
              }, "Notice saved on the website.");
            }}
          >
            <fieldset disabled={busy}>
              <legend className="visually-hidden">Notice details</legend>
              <label>
                Title
                <input
                  name="title"
                  maxLength={200}
                  required
                  defaultValue={editing?.title || ""}
                />
              </label>
              <label>
                Notice text
                <textarea
                  name="content"
                  maxLength={20000}
                  rows={7}
                  required
                  defaultValue={editing?.content || ""}
                />
              </label>
              {(preview || editing?.imageUrl) && (
                <img
                  className="website-notice-image"
                  src={preview || editing.imageUrl}
                  alt="Current notice"
                />
              )}
              <label>
                Image (optional, up to 5 MiB)
                <input
                  type="file"
                  name="image"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  onChange={(event) => setImage(event.target.files[0] || null)}
                />
              </label>
              {editing && (
                <p>Leave the image empty to keep the current image.</p>
              )}
              <div className="form-actions">
                <button className="action-button" type="submit">
                  {busy ? "Saving..." : "Save notice"}
                </button>
                {editing && (
                  <button
                    className="secondary-button"
                    type="button"
                    onClick={() => {
                      setEditing(null);
                      setImage(null);
                    }}
                  >
                    Cancel edit
                  </button>
                )}
              </div>
            </fieldset>
          </form>
        </section>
        <section className="invoice-panel">
          <h2>Website noticeboard</h2>
          {!notices.length && <p>No notices have been posted.</p>}
          {notices.map((notice) => (
            <article className="website-notice" key={notice._id}>
              {notice.imageUrl && (
                <img
                  className="website-notice-image"
                  src={notice.imageUrl}
                  alt=""
                />
              )}
              <h3>{notice.title}</h3>
              <p className="website-notice-text">{notice.content}</p>
              <div className="form-actions">
                <button
                  type="button"
                  className="secondary-button"
                  disabled={busy}
                  onClick={() => {
                    setEditing(notice);
                    setImage(null);
                  }}
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="danger-button"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm(`Delete the notice “${notice.title}”?`))
                      act(async () => {
                        await appRequest(app.id, `/notices/${notice._id}`, {
                          method: "DELETE",
                        });
                        if (editing?._id === notice._id) setEditing(null);
                        setVersion((value) => value + 1);
                      }, "Notice deleted.");
                  }}
                >
                  Delete
                </button>
              </div>
            </article>
          ))}
        </section>
      </div>
      <section className="invoice-panel">
        <h2>Weekly timetable</h2>
        <form
          className="stack-form"
          onSubmit={(event) => {
            event.preventDefault();
            act(async () => {
              await appRequest(app.id, "/timetable", {
                method: "PUT",
                body: { entries },
              });
            }, "Timetable saved on the website.");
          }}
        >
          <fieldset disabled={busy}>
            <legend className="visually-hidden">Timetable entries</legend>
            {entries.map((entry, index) => (
              <div key={index} className="website-timetable-row">
                {[
                  ["day", "Day", 40],
                  ["hours", "Hours", 200],
                  ["activities", "Activities", 2000],
                ].map(([field, label, max]) => (
                  <label key={field}>
                    {label}
                    <input
                      value={entry[field]}
                      required
                      maxLength={max}
                      onChange={(event) =>
                        setEntries((current) =>
                          current.map((row, position) =>
                            position === index
                              ? { ...row, [field]: event.target.value }
                              : row,
                          ),
                        )
                      }
                    />
                  </label>
                ))}
                <button
                  type="button"
                  className="secondary-button"
                  disabled={entries.length === 1}
                  aria-label={`Remove timetable row ${index + 1}`}
                  onClick={() =>
                    setEntries((current) =>
                      current.filter((_, position) => position !== index),
                    )
                  }
                >
                  Remove
                </button>
              </div>
            ))}
            <div className="form-actions">
              <button
                type="button"
                className="secondary-button"
                disabled={entries.length >= 31}
                onClick={() =>
                  setEntries((current) => [
                    ...current,
                    { day: "", hours: "", activities: "" },
                  ])
                }
              >
                Add row
              </button>
              <button
                type="submit"
                className="action-button"
                disabled={!entries.length}
              >
                {busy ? "Saving..." : "Save timetable"}
              </button>
            </div>
          </fieldset>
        </form>
      </section>
      <section className="invoice-panel">
        <h2>Register new admin</h2>
        <form
          className="stack-form"
          onSubmit={(event) => {
            event.preventDefault();
            const form = event.currentTarget;
            const fields = Object.fromEntries(new FormData(form));
            if (new TextEncoder().encode(fields.password).length > 72) {
              setError("Password must be at most 72 UTF-8 bytes.");
              return;
            }
            act(async () => {
              await appRequest(app.id, "/auth/register", {
                method: "POST",
                body: fields,
              });
              form.reset();
            }, "Admin registered.");
          }}
        >
          <fieldset disabled={busy}>
            <legend className="visually-hidden">New administrator</legend>
            <label>
              Username
              <input
                name="username"
                maxLength={100}
                autoComplete="off"
                required
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                minLength={12}
                maxLength={72}
                autoComplete="new-password"
                required
              />
            </label>
            <p>Use at least 12 characters, up to 72 UTF-8 bytes.</p>
            <div className="form-actions">
              <button className="action-button" type="submit">
                Register admin
              </button>
            </div>
          </fieldset>
        </form>
      </section>
    </div>
  );
}
