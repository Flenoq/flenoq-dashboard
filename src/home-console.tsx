import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, XAxis, YAxis } from "recharts";
import { api } from "./lib/api";
import { formatDateTime } from "./lib/date-time";
import { customPeriod, fillDailySeries, presetPeriod, rate, utcDateValue, type PeriodError, type PeriodRange } from "./lib/metrics-series";
import { workspaceUrl } from "./lib/navigation";
import { Button } from "./components/ui/button";
import { Input } from "./components/ui/input";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "./components/ui/chart";

type Metrics = {
  from: string; to: string;
  messages: Record<string, number>;
  contacts: number | null; campaigns: number | null;
  tracking: Record<string, number> | null;
  series: { day: string; count: number }[];
};
type Message = { id: string; status: string; created_at: string; delivery_status?: string };
type Campaign = { id: string; status: string; definition?: { name?: string; scheduled_at?: string } };
type Preset = 7 | 30 | 90 | "custom";

function formatRate(value: number | null, locale: string) {
  if (value === null) return "—";
  return new Intl.NumberFormat(locale, { style: "percent", maximumFractionDigits: 1 }).format(value);
}

function periodMessage(error: PeriodError, t: (key: string) => string) {
  if (error === "order") return t("homePeriodOrder");
  if (error === "future") return t("homePeriodFuture");
  return t("homePeriodInvalid");
}

function isFailure(item: Message) {
  return item.status === "failed" || item.delivery_status === "hard_bounce" || item.delivery_status === "complaint";
}

export function HomeConsole({ base, tenant, workspace }: { base: string; tenant: string; workspace: string }) {
  const { t, i18n } = useTranslation();
  const [preset, setPreset] = useState<Preset>(30);
  const [range, setRange] = useState<PeriodRange>(() => presetPeriod(30));
  const [customFrom, setCustomFrom] = useState(() => utcDateValue(presetPeriod(30).from));
  const [customTo, setCustomTo] = useState(() => utcDateValue(new Date()));
  const [customError, setCustomError] = useState<PeriodError | null>(null);
  const metrics = useQuery({
    queryKey: ["metrics-overview", base, range.from.toISOString(), range.to.toISOString()],
    queryFn: () => api<Metrics>(base + "/metrics/overview?" + new URLSearchParams({ from: range.from.toISOString(), to: range.to.toISOString() })),
    placeholderData: keepPreviousData,
  });
  const messages = useQuery({
    queryKey: ["workspace-messages", base],
    queryFn: () => api<{ items: Message[] }>(base + "/messages"),
  });
  const campaigns = useQuery({
    queryKey: ["workspace-campaigns", base],
    queryFn: () => api<{ items: Campaign[] }>(base + "/campaigns"),
  });
  const data = metrics.data;
  const series = useMemo(() => data ? fillDailySeries(data.series, new Date(data.from), new Date(data.to)) : [], [data]);
  const delivery = useMemo(() => data ? [
    { key: "delivered", value: data.messages.delivered || 0 },
    { key: "hard_bounce", value: data.messages.hard_bounce || 0 },
    { key: "complaint", value: data.messages.complaint || 0 },
    { key: "failed", value: data.messages.failed || 0 },
    { key: "held", value: data.messages.held || 0 },
  ] : [], [data]);
  const failures = messages.data?.items.filter(isFailure).slice(0, 6) ?? [];
  const upcoming = campaigns.data?.items.filter(item => item.status === "scheduled").slice(0, 6) ?? [];
  const volumeConfig = { count: { label: t("homeMessages"), color: "var(--teal)" } } satisfies ChartConfig;
  const deliveryConfig = {
    delivered: { label: t("homeDelivered"), color: "var(--teal)" },
    hard_bounce: { label: t("homeBounces"), color: "var(--navy)" },
    complaint: { label: t("homeComplaints"), color: "var(--mint)" },
    failed: { label: t("homeFailed"), color: "var(--destructive)" },
    held: { label: t("homeHeld"), color: "var(--muted-foreground)" },
  } satisfies ChartConfig;
  const total = data?.messages.total || 0;
  const metricsBusy = metrics.isFetching;
  const metricsPending = metrics.isPending && !data;
  function selectPreset(days: 7 | 30 | 90) {
    setPreset(days);
    setCustomError(null);
    setRange(presetPeriod(days));
  }
  function selectCustom() {
    const from = utcDateValue(range.from);
    const to = utcDateValue(range.to);
    setPreset("custom");
    setCustomFrom(from);
    setCustomTo(to);
    const next = customPeriod(from, to);
    if ("error" in next) setCustomError(next.error);
    else { setCustomError(null); setRange(next); }
  }
  function applyCustom(from: string, to: string) {
    setCustomFrom(from);
    setCustomTo(to);
    const next = customPeriod(from, to);
    if ("error" in next) { setCustomError(next.error); return; }
    setCustomError(null);
    setRange(next);
  }
  return <div className="workspace-stack home-console">
    <div className="page-heading">
      <div><h1>{t("home")}</h1><p>{t("homeDesc")}</p></div>
      <div className="home-period">
        <div className="workspace-actions" role="group" aria-label={t("homePeriod")}>
          {([7, 30, 90] as const).map(value =>
            <Button key={value} type="button" variant={preset === value ? "default" : "outline"} aria-pressed={preset === value} onClick={() => selectPreset(value)}>{t("homeDays", { n: value })}</Button>)}
          <Button type="button" variant={preset === "custom" ? "default" : "outline"} aria-pressed={preset === "custom"} onClick={selectCustom}>{t("homeCustom")}</Button>
        </div>
        {preset === "custom" && <div className="home-custom">
          <label>{t("homeFrom")}<Input type="date" value={customFrom} max={customTo || utcDateValue(new Date())} onChange={event => applyCustom(event.target.value, customTo)} /></label>
          <label>{t("homeTo")}<Input type="date" value={customTo} min={customFrom} max={utcDateValue(new Date())} onChange={event => applyCustom(customFrom, event.target.value)} /></label>
        </div>}
        {customError && <p role="alert" className="error">{periodMessage(customError, t)}</p>}
      </div>
    </div>
    {metricsPending && <p role="status">{t("loading")}</p>}
    {metrics.isError && !data && <p role="alert" className="error">{t("homeError")}</p>}
    {metrics.isError && data && <p role="alert" className="error">{t("homeError")}</p>}
    {metricsBusy && data && <p role="status" className="home-updating">{t("homeUpdating")}</p>}
    {(data || metricsPending) && <>
      <div className="home-kpis">
        <div className="metric-card" aria-busy={metricsBusy || undefined}><span>{t("homeSent")}</span><strong>{data ? total.toLocaleString(i18n.language) : "—"}</strong></div>
        <div className="metric-card" aria-busy={metricsBusy || undefined}><span>{t("homeDeliveryRate")}</span><strong>{data ? formatRate(rate(data.messages.delivered || 0, total), i18n.language) : "—"}</strong></div>
        <div className="metric-card" aria-busy={metricsBusy || undefined}><span>{t("homeBounces")}</span><strong>{data ? (data.messages.hard_bounce || 0).toLocaleString(i18n.language) : "—"}</strong></div>
        <div className="metric-card" aria-busy={metricsBusy || undefined}><span>{t("homeObservedOpens")}</span><strong>{data ? (data.tracking ? (data.tracking.observed_opens || 0).toLocaleString(i18n.language) : "—") : "—"}</strong></div>
        <div className="metric-card" aria-busy={metricsBusy || undefined}><span>{t("homeObservedClicks")}</span><strong>{data ? (data.tracking ? (data.tracking.observed_clicks || 0).toLocaleString(i18n.language) : "—") : "—"}</strong></div>
        <div className="metric-card" aria-busy={metricsBusy || undefined}><span>{t("homeNewContacts")}</span><strong>{data ? (data.contacts === null ? "—" : data.contacts.toLocaleString(i18n.language)) : "—"}</strong></div>
      </div>
      {data && !data.tracking && <p className="home-note">{t("homeTrackingUnavailable")}</p>}
      {data && data.contacts === null && <p className="home-note">{t("homeContactsUnavailable")}</p>}
      <div className="home-charts">
        <section className="workspace-section home-chart" aria-busy={metricsBusy || undefined}>
          <h2>{t("homeVolume")}</h2>
          {data ? <ChartContainer config={volumeConfig} className="aspect-auto h-[260px] w-full">
            <AreaChart data={series} accessibilityLayer>
              <CartesianGrid vertical={false} />
              <XAxis dataKey="day" tickLine={false} axisLine={false} tickMargin={8} minTickGap={24}
                tickFormatter={value => String(value).slice(5)} />
              <YAxis allowDecimals={false} tickLine={false} axisLine={false} width={36} domain={[0, (max: number) => Math.max(1, max)]} />
              <ChartTooltip content={<ChartTooltipContent />} />
              <Area dataKey="count" type="monotone" fill="var(--color-count)" fillOpacity={0.18} stroke="var(--color-count)" />
            </AreaChart>
          </ChartContainer> : <p role="status">{t("loading")}</p>}
        </section>
        <section className="workspace-section home-chart" aria-busy={metricsBusy || undefined}>
          <h2>{t("homeDelivery")}</h2>
          {data ? <ChartContainer config={deliveryConfig} className="aspect-auto h-[260px] w-full">
            <BarChart data={delivery} accessibilityLayer layout="vertical" margin={{ left: 8, right: 12 }}>
              <CartesianGrid horizontal={false} />
              <XAxis type="number" allowDecimals={false} tickLine={false} axisLine={false} />
              <YAxis type="category" dataKey="key" tickLine={false} axisLine={false} width={108}
                tickFormatter={value => String(deliveryConfig[value as keyof typeof deliveryConfig]?.label || value)} />
              <ChartTooltip content={<ChartTooltipContent nameKey="key" />} />
              <Bar dataKey="value" radius={6}>
                {delivery.map(item => <Cell key={item.key} fill={deliveryConfig[item.key as keyof typeof deliveryConfig].color} />)}
              </Bar>
            </BarChart>
          </ChartContainer> : <p role="status">{t("loading")}</p>}
        </section>
      </div>
    </>}
    <div className="home-panels">
      <section className="workspace-section">
        <div className="home-panel-head"><h2>{t("homeFailures")}</h2><Link to={workspaceUrl(tenant, workspace, "messages")}>{t("homeViewMessages")}</Link></div>
        {messages.isPending ? <p role="status">{t("loading")}</p> :
          messages.isError ? <p role="alert" className="error">{t("homeFailuresError")}</p> :
          !failures.length ? <p className="empty">{t("homeNoFailures")}</p> :
          <ul className="home-list">{failures.map(item => <li key={item.id}>
            <code>{item.id}</code>
            <span>{item.delivery_status === "hard_bounce" ? t("homeBounces") : item.delivery_status === "complaint" ? t("homeComplaints") : t("homeFailed")}</span>
            <time dateTime={item.created_at}>{formatDateTime(item.created_at, i18n.language)}</time>
          </li>)}</ul>}
      </section>
      <section className="workspace-section">
        <div className="home-panel-head"><h2>{t("homeUpcoming")}</h2><Link to={workspaceUrl(tenant, workspace, "campaigns")}>{t("homeViewCampaigns")}</Link></div>
        {campaigns.isPending ? <p role="status">{t("loading")}</p> :
          campaigns.isError && campaigns.error instanceof Error && campaigns.error.message === "403" ? <p className="empty">{t("homeCampaignsUnavailable")}</p> :
          campaigns.isError ? <p role="alert" className="error">{t("homeUpcomingError")}</p> :
          !upcoming.length ? <p className="empty">{t("homeNoUpcoming")}</p> :
          <ul className="home-list">{upcoming.map(item => <li key={item.id}>
            <span>{item.definition?.name || item.id}</span>
            <time dateTime={item.definition?.scheduled_at}>{item.definition?.scheduled_at ? formatDateTime(item.definition.scheduled_at, i18n.language) : "—"}</time>
          </li>)}</ul>}
      </section>
    </div>
  </div>;
}
