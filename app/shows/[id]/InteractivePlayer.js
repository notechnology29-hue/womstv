"use client";

import { useRef } from "react";
import MuxPlayer from "@mux/mux-player-react";
import { generateThumbnail } from "@/lib/thumbnail";
import { usePlaybackTelemetry } from "@/components/usePlaybackTelemetry";

export default function InteractivePlayer({ show, relatedShows }) {
  // 1. Create a reference to target the Mux Player DOM element
  const playerRef = useRef(null);
  usePlaybackTelemetry(playerRef, show.databaseId);

  // 2. Function to request full screen across different browsers (Chrome, Safari, iOS)
  const triggerFullScreen = () => {
    const player = playerRef.current;
    if (!player) return;

    if (player.requestFullscreen) {
      player.requestFullscreen();
    } else if (player.webkitRequestFullscreen) { /* Safari & iOS */
      player.webkitRequestFullscreen();
    } else if (player.msRequestFullscreen) { /* Edge */
      player.msRequestFullscreen();
    }
  };

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: `
        .watch-shell {
          background-color: transparent;
          color: var(--wom-bright-white);
          min-height: 100vh;
        }

        /* Apple TV styled wrapper */
        .player-wrapper {
          width: 100%;
          max-width: 1400px;
          margin: 0 auto;
          background-color: #000;
          aspect-ratio: 16 / 9;
          border-radius: 12px;
          border: 1px solid rgba(255, 255, 255, 0.1);
          box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.7);
          overflow: hidden;
        }

        .show-header {
          max-width: 1400px;
          margin: 0 auto;
          padding: 30px 40px;
          border-bottom: 1px solid rgba(255,255,255,0.05);
        }

        .show-title {
          font-size: 2.5rem;
          margin: 0 0 10px 0;
          font-weight: 800;
        }

        .show-meta-row {
          display: flex;
          align-items: center;
          gap: 15px;
          color: var(--wom-metallic-silver);
          font-size: 1rem;
          margin-bottom: 20px;
        }

        .tag {
          background: rgba(255, 255, 255, 0.07);
          border: 1px solid var(--glass-border);
          padding: 4px 10px;
          border-radius: var(--radius-sm);
          font-size: 0.85rem;
          color: var(--wom-cyan-blue);
          border: 1px solid rgba(32, 213, 255, 0.2);
        }

        .action-row {
          display: flex;
          gap: 15px;
          margin-bottom: 30px;
          flex-wrap: wrap;
        }

        .btn-primary {
          background-color: var(--wom-bright-white);
          color: var(--wom-jet-black);
          border: none;
          padding: 12px 28px;
          font-size: 1rem;
          font-weight: bold;
          border-radius: var(--radius-sm);
          cursor: pointer;
          transition: background-color 0.2s;
        }

        .btn-primary:hover {
          background-color: var(--wom-metallic-silver);
        }

        .btn-secondary {
          background-color: transparent;
          color: var(--wom-bright-white);
          border: 1px solid rgba(255,255,255,0.2);
          padding: 12px 28px;
          font-size: 1rem;
          font-weight: bold;
          border-radius: var(--radius-sm);
          cursor: pointer;
          transition: border-color 0.2s;
        }

        .btn-secondary:hover {
          border-color: var(--wom-bright-white);
        }

        .show-details-grid {
          display: grid;
          grid-template-columns: 1fr;
          gap: 40px;
          max-width: 1400px;
          margin: 0 auto;
        }

        @media (min-width: 768px) {
          .show-details-grid {
             grid-template-columns: 2fr 1fr;
          }
        }

        .synopsis p { line-height: 1.6; font-size: 1.1rem; opacity: 0.9; }
        .credits h4 { color: var(--wom-metallic-silver); margin: 0 0 5px 0; font-size: 0.9rem; text-transform: uppercase; }
        .credits p { margin: 0 0 20px 0; font-size: 1rem; }

        .related-section {
          max-width: 1400px;
          margin: 60px auto 40px auto;
          padding: 0 40px;
        }

        .related-section h3 {
          font-size: 1.4rem;
          margin-bottom: 20px;
        }

        .video-row {
          display: flex;
          gap: 20px;
          overflow-x: auto;
          scrollbar-width: none;
        }

        .video-card {
            min-width: 300px;
            background: var(--glass-fill);
            -webkit-backdrop-filter: var(--glass-filter);
            backdrop-filter: var(--glass-filter);
            box-shadow: var(--glass-shadow);
            border-radius: var(--radius-md);
            overflow: hidden;
            border: 1px solid rgba(255, 255, 255, 0.05);
            transition: border-color 0.3s;
            text-decoration: none;
            color: inherit;
        }

        .video-card:hover {
            border-color: var(--wom-cyan-blue);
        }

        .thumbnail {
            height: 170px;
            background-color: #0b1d36;
            display: flex;
            align-items: center;
            justify-content: center;
            opacity: 0.5;
        }

        .card-info { padding: 16px; }
        .card-info h4 { margin: 0 0 6px 0; font-size: 1.1rem; }
        .card-info p { margin: 0; font-size: 0.9rem; opacity: 0.6; }

        @media (max-width: 640px) {
          .player-wrapper {
            aspect-ratio: 16 / 10;
            border-radius: 0; /* Flat edges on mobile look better */
          }

          .show-header,
          .related-section {
            padding-left: 16px;
            padding-right: 16px;
          }

          .show-title {
            font-size: 2rem;
          }

          .show-meta-row {
            align-items: flex-start;
            flex-direction: column;
            gap: 8px;
          }

          .action-row {
            flex-direction: column;
            gap: 10px;
          }

          .btn-primary,
          .btn-secondary {
            width: 100%;
            min-height: 44px;
          }

          .show-details-grid {
            gap: 24px;
          }

          .related-section {
            margin-top: 40px;
          }

          .video-card {
            min-width: min(82vw, 300px);
          }
        }
      `}} />

      <main className="watch-shell">
        <div className="player-wrapper">
          {/* 3. The Clean Apple TV Style Mux Player */}
          <MuxPlayer
            ref={playerRef}
            streamType="on-demand"
            playbackId={show.muxPlaybackId}
            primaryColor="#FFFFFF"
            secondaryColor="rgba(0, 0, 0, 0.4)"
            accentColor="#FFFFFF"
            style={{ 
              width: "100%", 
              height: "100%",
              "--media-control-bar-background": "rgba(20, 20, 20, 0.65)",
              "--media-control-hover-background": "rgba(255, 255, 255, 0.15)",
              "--media-range-track-height": "4px",
              "--media-range-thumb-background": "#FFFFFF",
            }}
          />
        </div>

        <section className="show-header">
          <h1 className="show-title">{show.title}</h1>
          
          <div className="show-meta-row">
            <span>{show.meta}</span>
            {show.tags?.map(tag => (
              <span key={tag} className="tag">{tag}</span>
            ))}
          </div>

          <div className="action-row">
            <button className="btn-primary" onClick={() => playerRef.current?.play()}>▶ Play</button>
            <button className="btn-secondary" onClick={triggerFullScreen}>⛶ Full Screen</button>
            <button className="btn-secondary">+ Add to List</button>
          </div>

          <div className="show-details-grid">
            <div className="synopsis">
              <p>{show.description}</p>
            </div>
            <div className="credits">
              <h4>Director</h4>
              <p>{show.director}</p>
              
              <h4>Featuring</h4>
              <p>{show.cast?.join(", ")}</p>
            </div>
          </div>
        </section>

        <section className="related-section">
          <h3>Related Content</h3>
          <div className="video-row">
            {relatedShows.map((item) => (
              <a key={item.id} href={`/shows/${item.id}`} className="video-card">
                <div className="thumbnail" style={{ backgroundImage: `url(${generateThumbnail(item.title, item.meta)})`, backgroundSize: "cover", opacity: 1 }} />
                <div className="card-info">
                  <h4>{item.title}</h4>
                  <p>{item.meta}</p>
                </div>
              </a>
            ))}
          </div>
        </section>
      </main>
    </>
  );
}