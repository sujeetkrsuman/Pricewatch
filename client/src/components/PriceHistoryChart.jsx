import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  ReferenceLine,
} from 'recharts';
import { format } from 'date-fns';
import { formatPrice } from '../utils/formatters';
import { TrendingDown } from 'lucide-react';

const TIME_RANGES = [
  { label: '7D', value: '7d' },
  { label: '30D', value: '30d' },
  { label: '90D', value: '90d' },
  { label: '180D', value: '180d' },
  { label: '1Y', value: '365d' },
];

function CustomTooltip({ active, payload, label }) {
  if (active && payload && payload.length) {
    return (
      <div className="bg-white rounded-xl shadow-card border border-slate-100 p-3 text-sm">
        <p className="text-slate-500 text-xs mb-1">
          {format(new Date(label), 'MMM d, yyyy')}
        </p>
        <p className="font-bold text-slate-900 font-display text-base">
          {formatPrice(payload[0].value)}
        </p>
        {payload[0].payload.verificationStatus === 'demo' && (
          <p className="text-violet-500 text-xs mt-1">Sample data</p>
        )}
      </div>
    );
  }
  return null;
}

export default function PriceHistoryChart({
  observations = [],
  range,
  onRangeChange,
  targetPrice,
  loading = false,
  error = null,
}) {
  const chartData = observations.map((o) => ({
    date: o.observedAt,
    price: o.price,
    verificationStatus: o.verificationStatus,
  }));

  if (loading) {
    return (
      <div className="card p-5">
        <div className="flex items-center justify-between mb-4">
          <div className="skeleton-text w-40 h-5" />
          <div className="flex gap-1">
            {TIME_RANGES.map((r) => (
              <div key={r.value} className="skeleton w-10 h-7 rounded-md" />
            ))}
          </div>
        </div>
        <div className="skeleton w-full h-48 rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="card p-5">
        <p className="text-red-500 text-sm">{error}</p>
      </div>
    );
  }

  const hasData = chartData.length > 0;
  const isDemoData = observations.some((o) => o.isDemoData || o.verificationStatus === 'demo');

  return (
    <div className="card p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h3 className="font-semibold text-slate-800">Price History</h3>
          {hasData ? (
            <p className="text-xs text-slate-500 mt-0.5">
              {observations.length} observation{observations.length !== 1 ? 's' : ''} in selected range
              {isDemoData && <span className="text-violet-500 ml-1">· Sample data</span>}
            </p>
          ) : (
            <p className="text-xs text-slate-400 mt-0.5">No observations in selected range</p>
          )}
        </div>

        {/* Range selector */}
        <div className="flex gap-1 bg-slate-100 p-1 rounded-lg">
          {TIME_RANGES.map((r) => (
            <button
              key={r.value}
              onClick={() => onRangeChange && onRangeChange(r.value)}
              className={`px-2.5 py-1 rounded-md text-xs font-medium transition-all ${
                range === r.value
                  ? 'bg-white text-primary-700 shadow-sm'
                  : 'text-slate-500 hover:text-slate-700'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      {/* Chart or empty state */}
      {hasData ? (
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={chartData} margin={{ top: 5, right: 10, left: 10, bottom: 5 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#f1f5f9" vertical={false} />
            <XAxis
              dataKey="date"
              tickFormatter={(d) => format(new Date(d), 'MMM d')}
              tick={{ fill: '#94a3b8', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tickFormatter={(v) => `₹${(v / 1000).toFixed(0)}k`}
              tick={{ fill: '#94a3b8', fontSize: 11 }}
              axisLine={false}
              tickLine={false}
              width={50}
            />
            <Tooltip content={<CustomTooltip />} />
            {targetPrice && (
              <ReferenceLine
                y={targetPrice}
                stroke="#8b5cf6"
                strokeDasharray="4 4"
                label={{
                  value: `Target ₹${targetPrice.toLocaleString('en-IN')}`,
                  fill: '#8b5cf6',
                  fontSize: 11,
                  position: 'insideTopLeft',
                }}
              />
            )}
            <Line
              type="monotone"
              dataKey="price"
              stroke="#3b82f6"
              strokeWidth={2.5}
              dot={chartData.length <= 14}
              activeDot={{ r: 5, strokeWidth: 2, stroke: '#fff', fill: '#3b82f6' }}
            />
          </LineChart>
        </ResponsiveContainer>
      ) : (
        <div className="empty-state h-48">
          <TrendingDown className="empty-state-icon w-12 h-12 text-slate-200" />
          <p className="empty-state-title text-sm">No price data for this range</p>
          <p className="empty-state-text text-xs">
            Price observations will appear here as they are recorded.
            Try a wider time range, or import historical data via CSV.
          </p>
        </div>
      )}
    </div>
  );
}
