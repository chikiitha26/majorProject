import React from "react";
import { ResponsiveContainer, BarChart, Bar, XAxis, Tooltip } from "recharts";

export default function WeeklyProgressChart({ data }) {
  return (
    <section className="card">
      <h2>📈 Weekly Progress</h2>
      <ResponsiveContainer width="100%" height={250}>
        <BarChart data={data}>
          <XAxis dataKey="day" />
          <Tooltip />
          <Bar dataKey="hours" fill="#4338ca" radius={[8, 8, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </section>
  );
}