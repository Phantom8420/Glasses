"use client";

import { CalendarScreen } from "@/components/calendar/CalendarScreen";
import { InsightsScreen } from "@/components/insights/InsightsScreen";
import { ViewSwitch } from "@/components/insights/ViewSwitch";
import { useData } from "@/components/DataProvider";

export default function Home() {
  const { db, ready } = useData();
  return (
    <div className="flex flex-col gap-6">
      {ready && <ViewSwitch />}
      {ready && db.settings.homeView === "insights" ? <InsightsScreen /> : <CalendarScreen />}
    </div>
  );
}
