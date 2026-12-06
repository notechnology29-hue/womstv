import { fetchScheduleEntries } from "@/lib/supabase";
import ScheduleClient from "./ScheduleClient";

// Shown only until an admin adds real entries via /admin/schedule.
const fallbackScheduleData = [
  {
    date: "Today",
    events: [
      {
        id: 1,
        time: "7:00 PM",
        type: "LIVE",
        title: "Wicked Awesome Comedy: Live",
        description: "A live broadcast of tonight's stand-up showcase from the main stage.",
        duration: 90,
      },
      {
        id: 2,
        time: "9:00 PM",
        type: "PREMIERE",
        title: "Night Signal: Episode 4",
        description: "The highly anticipated new episode drops exclusively on Word of Mouth.",
        duration: 45,
      },
    ],
  },
  {
    date: "Tomorrow",
    events: [
      {
        id: 3,
        time: "6:00 PM",
        type: "LIVE",
        title: "The Studio Session",
        description: "Live acoustic performances and interviews with local indie artists.",
        duration: 60,
      },
      {
        id: 4,
        time: "8:00 PM",
        type: "PREMIERE",
        title: "Documentary: The Last Echo",
        description: "A deep dive into the underground music scene shaping the city.",
        duration: 120,
      },
    ],
  },
];

export const dynamic = "force-dynamic";

export default async function SchedulePage() {
  const entries = await fetchScheduleEntries();
  const scheduleData = entries.length > 0 ? entries : fallbackScheduleData;

  return <ScheduleClient scheduleData={scheduleData} />;
}
