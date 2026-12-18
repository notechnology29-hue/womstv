"use client";

import { useState, useTransition } from "react";
import { addScheduleEntry, deleteScheduleEntry } from "./actions";

export default function ScheduleManager({ entries }) {
  const [isPending, startTransition] = useTransition();
  const [errorMessage, setErrorMessage] = useState("");

  const handleSubmit = (e) => {
    e.preventDefault();
    setErrorMessage("");
    const form = e.currentTarget;
    const formData = new FormData(form);

    startTransition(async () => {
      try {
        await addScheduleEntry(formData);
        form.reset();
      } catch (err) {
        setErrorMessage(err.message);
      }
    });
  };

  return (
    <>
      <style
        dangerouslySetInnerHTML={{
          __html: `
        .schedule-form {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
          gap: 15px;
          background: var(--glass-fill);
          -webkit-backdrop-filter: var(--glass-filter);
          backdrop-filter: var(--glass-filter);
          box-shadow: var(--glass-shadow);
          border: 1px solid var(--border-soft);
          border-radius: var(--radius-lg);
          padding: 25px;
          margin-bottom: 30px;
        }

        .schedule-form .full-width {
          grid-column: 1 / -1;
        }

        .schedule-form label {
          display: flex;
          flex-direction: column;
          gap: 6px;
          font-size: 0.8rem;
          font-weight: bold;
          color: var(--wom-metallic-silver);
          text-transform: uppercase;
          letter-spacing: 0.5px;
        }

        .schedule-form input,
        .schedule-form select,
        .schedule-form textarea {
          background: var(--glass-inset);
          border: 1px solid rgba(255,255,255,0.1);
          color: var(--wom-bright-white);
          padding: 10px;
          border-radius: var(--radius-sm);
          font-size: 0.95rem;
          font-family: inherit;
        }

        .schedule-form button {
          grid-column: 1 / -1;
          justify-self: start;
        }

        .schedule-entry-row {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 15px;
          background: var(--glass-inset);
          border-radius: var(--radius-md);
          margin-bottom: 10px;
        }

        .schedule-entry-row .entry-meta {
          font-size: 0.85rem;
          color: var(--wom-metallic-silver);
        }

        .deny-btn {
          background: transparent;
          border: 1px solid rgba(255, 77, 77, 0.4);
          color: #ff4d4d;
          padding: 8px 16px;
          border-radius: var(--radius-sm);
          font-size: 0.85rem;
          font-weight: bold;
          cursor: pointer;
        }

        .deny-btn:hover {
          background: rgba(255, 77, 77, 0.1);
        }
      `,
        }}
      />

      <form className="schedule-form" onSubmit={handleSubmit}>
        <label>
          Date
          <input type="date" name="air_date" required />
        </label>
        <label>
          Time
          <input type="time" name="air_time" required />
        </label>
        <label>
          Type
          <select name="type" defaultValue="LIVE">
            <option value="LIVE">Live</option>
            <option value="PREMIERE">Premiere</option>
          </select>
        </label>
        <label>
          Duration (min)
          <input type="number" name="duration" defaultValue={30} min={5} step={5} required />
        </label>
        <label className="full-width">
          Title
          <input type="text" name="title" required placeholder="Word of Mouth Live" />
        </label>
        <label className="full-width">
          Description
          <textarea name="description" rows={2} placeholder="Short description shown on the schedule page" />
        </label>

        {errorMessage && <p style={{ color: "#ff4d4d", gridColumn: "1 / -1" }}>{errorMessage}</p>}

        <button type="submit" className="primary-btn" disabled={isPending}>
          {isPending ? "Saving..." : "+ Add to Schedule"}
        </button>
      </form>

      <div>
        {entries.length === 0 ? (
          <p style={{ color: "var(--wom-metallic-silver)" }}>No programming scheduled yet.</p>
        ) : (
          entries.map((entry) => (
            <div key={entry.id} className="schedule-entry-row">
              <div>
                <strong>{entry.title}</strong>
                <div className="entry-meta">
                  {entry.air_date} • {entry.air_time} • {entry.type} • {entry.duration_minutes} min
                </div>
              </div>
              <button
                className="deny-btn"
                disabled={isPending}
                onClick={() => startTransition(() => deleteScheduleEntry(entry.id))}
              >
                Remove
              </button>
            </div>
          ))
        )}
      </div>
    </>
  );
}
