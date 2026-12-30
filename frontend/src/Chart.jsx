import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  PieChart,
  Pie,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
  Cell,
} from "recharts";

import { useReducedMotion } from "framer-motion";
const colors = ["series", "teal", "gold", "blue", "rose", "violet"].map(
  (name) => "var(--" + name + ")",
);
export default function Chart({ chart, columns, mode }) {
  const animate = !useReducedMotion();
  const axes = (
    <>
      <CartesianGrid stroke="var(--line)" strokeDasharray="3 5" />
      <XAxis dataKey="label" />
      <YAxis />
      <Tooltip />
    </>
  );
  return (
    <ResponsiveContainer width="100%" height={310}>
      {mode === "Bar" ? (
        <BarChart data={chart}>
          {axes}
          <Bar
            radius={[5, 5, 0, 0]}
            isAnimationActive={animate}
            animationDuration={320}
            dataKey="value"
            name={columns[1]}
            fill={colors[0]}
          />
        </BarChart>
      ) : mode === "Line" ? (
        <LineChart data={chart}>
          {axes}
          <Line
            isAnimationActive={animate}
            animationDuration={320}
            dataKey="value"
            name={columns[1]}
            strokeWidth={3}
            stroke={colors[0]}
          />
        </LineChart>
      ) : (
        <PieChart>
          <Pie
            data={chart}
            isAnimationActive={animate}
            animationDuration={320}
            dataKey="value"
            nameKey="label"
            label
          >
            {chart.map((_, i) => (
              <Cell key={i} fill={colors[i % colors.length]} />
            ))}
          </Pie>
          <Tooltip />
        </PieChart>
      )}
    </ResponsiveContainer>
  );
}
