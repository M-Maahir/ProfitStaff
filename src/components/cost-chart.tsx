"use client";

import {
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";

import type { MarginCalculateResponse } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

const COLORS = {
  salary: "#284B80",
  expenses: "#64748B",
  profit: "#087F5B",
  loss: "#B42318",
};

interface CostChartProps {
  result: MarginCalculateResponse;
  currency: string;
}

export function CostChart({ result, currency }: CostChartProps) {
  const salary = result.monthly.gross_pay;
  const expenses = result.monthly.additional_expenses;
  const profit = Math.max(result.monthly.profit, 0);
  const loss = Math.max(-result.monthly.profit, 0);

  const data = [
    { name: "Salary", value: salary, color: COLORS.salary },
    { name: "Expenses", value: expenses, color: COLORS.expenses },
    ...(profit > 0
      ? [{ name: "Profit", value: profit, color: COLORS.profit }]
      : []),
    ...(loss > 0 ? [{ name: "Loss", value: loss, color: COLORS.loss }] : []),
  ].filter((item) => item.value > 0);

  if (data.length === 0) {
    return (
      <p className="text-sm text-muted">No composition data to chart.</p>
    );
  }

  return (
    <div className="mx-auto h-40 w-full max-w-[220px]">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart margin={{ top: 0, right: 0, bottom: 0, left: 0 }}>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="42%"
            innerRadius={36}
            outerRadius={54}
            paddingAngle={2}
          >
            {data.map((entry) => (
              <Cell key={entry.name} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            formatter={(value) =>
              formatCurrency(
                typeof value === "number" ? value : Number(value),
                currency,
              )
            }
          />
          <Legend
            verticalAlign="bottom"
            align="center"
            iconSize={8}
            wrapperStyle={{ fontSize: 12, lineHeight: "16px", color: "#172B4D" }}
          />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
