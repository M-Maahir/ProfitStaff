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
  salary: "#0f766e",
  expenses: "#b45309",
  profit: "#15803d",
  loss: "#b91c1c",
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
      <p className="text-sm text-slate-500">No composition data to chart.</p>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            cx="50%"
            cy="50%"
            innerRadius={55}
            outerRadius={90}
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
          <Legend />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}
