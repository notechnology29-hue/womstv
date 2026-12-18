import styles from "./Dashboard.module.css";

export type VideoMetric = {
  show_id: string;
  title: string;
  artist_id: string | null;
  genre: string | null;
  views: number;
  unique_viewers: number;
  watch_seconds: number;
  completion_rate: number;
};
export type DailyMetric = { view_date: string; views: number; unique_viewers: number };

export default function AnalyticsPanel({ metrics, daily, uniqueViewers, admin = false, publishedCount = 0 }: {
  metrics: VideoMetric[]; daily: DailyMetric[]; uniqueViewers: number; admin?: boolean; publishedCount?: number;
}) {
  const views = metrics.reduce((total, item) => total + Number(item.views), 0);
  const seconds = metrics.reduce((total, item) => total + Number(item.watch_seconds), 0);
  const completion = views ? metrics.reduce((total, item) => total + Number(item.completion_rate) * Number(item.views), 0) / views : 0;
  const today = new Date().toISOString().slice(0, 10);
  const dailyMap = new Map(daily.map((item) => [item.view_date, item]));
  const days = Array.from({ length: 30 }, (_, index) => {
    const date = new Date(`${today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() - (29 - index));
    const key = date.toISOString().slice(0, 10);
    return { date: key, views: Number(dailyMap.get(key)?.views ?? 0) };
  });
  const maxViews = Math.max(1, ...days.map((day) => day.views));
  const ordered = [...metrics].sort((first, second) => Number(second.views) - Number(first.views));

  return (
    <>
      <div className={styles.kpis}>
        <div className={styles.kpi}><span className={styles.muted}>{admin ? "Platform views" : "Total views"}</span><strong>{views.toLocaleString()}</strong></div>
        <div className={styles.kpi}><span className={styles.muted}>{admin ? "Daily active viewers" : "Unique viewers"}</span><strong>{Number(admin ? dailyMap.get(today)?.unique_viewers ?? 0 : uniqueViewers).toLocaleString()}</strong></div>
        <div className={styles.kpi}><span className={styles.muted}>Watch hours</span><strong>{(seconds / 3600).toFixed(1)}</strong></div>
        <div className={styles.kpi}><span className={styles.muted}>{admin ? "Published shows" : "Avg completion"}</span><strong>{admin ? publishedCount.toLocaleString() : `${completion.toFixed(1)}%`}</strong></div>
      </div>
      <section className={styles.section}>
        <h2>Views over the last 30 days</h2>
        <div className={styles.chart} role="img" aria-label={`Daily views over the last 30 days, ${views} total all-time views`}>
          {days.map((day) => <div key={day.date} className={styles.barColumn} title={`${day.date}: ${day.views} views`}><span className={styles.bar} style={{ height: `${(day.views / maxViews) * 100}%` }} /></div>)}
        </div>
        <div className={styles.chartLabels}><span>{days[0].date}</span><span>{today}</span></div>
      </section>
      <section className={styles.section}>
        <h2>{admin ? "Top shows" : "Video performance"}</h2>
        {ordered.length === 0 ? <p className={styles.empty}>No videos yet.</p> : (
          <div className={styles.tableWrap}><table className={styles.table}>
            <thead><tr><th>Show</th><th>Views</th><th>Viewers</th><th>Watch hours</th><th>Completion</th></tr></thead>
            <tbody>{(admin ? ordered.slice(0, 10) : ordered).map((item) => (
              <tr key={item.show_id}><td>{item.title}</td><td>{Number(item.views).toLocaleString()}</td><td>{Number(item.unique_viewers).toLocaleString()}</td><td>{(Number(item.watch_seconds) / 3600).toFixed(1)}</td><td>{Number(item.completion_rate).toFixed(1)}%</td></tr>
            ))}</tbody>
          </table></div>
        )}
      </section>
    </>
  );
}