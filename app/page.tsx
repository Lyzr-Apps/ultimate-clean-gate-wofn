'use client'

import React, { useState, useEffect, useCallback } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import { listSchedules, pauseSchedule, resumeSchedule, triggerScheduleNow, updateScheduleMessage, cronToHuman, getScheduleLogs } from '@/lib/scheduler'
import type { Schedule, ExecutionLog } from '@/lib/scheduler'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { Switch } from '@/components/ui/switch'
import { Separator } from '@/components/ui/separator'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { IoSettingsOutline } from 'react-icons/io5'
import { FiTrendingUp, FiTrendingDown, FiMinus, FiPlus, FiX, FiClock, FiMail, FiPlay, FiPause, FiRefreshCw, FiChevronDown, FiChevronUp, FiCalendar, FiCheckCircle, FiAlertCircle } from 'react-icons/fi'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------
const AGENT_ID = '699db5ff6a096c5237b8b0e1'
const DEFAULT_SCHEDULE_ID = '699db605399dfadeac3913fa'
const LS_WATCHLIST = 'stockpulse_watchlist'
const LS_EMAIL = 'stockpulse_email'
const LS_HISTORY = 'stockpulse_history'
const LS_SCHEDULE_ID = 'stockpulse_schedule_id'
const DEFAULT_WATCHLIST = ['AAPL', 'TSLA', 'NVDA']
const MAX_HISTORY = 30

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------
interface StockItem {
  ticker?: string
  company_name?: string
  current_price?: string
  price_change?: string
  percent_change?: string
  premarket_price?: string
  premarket_change?: string
  aftermarket_price?: string
  aftermarket_change?: string
  key_news?: string
  analyst_insight?: string
  direction?: string
}

interface AnalysisResult {
  analysis_date?: string
  market_sentiment?: string
  watchlist_analysis?: StockItem[]
  email_sent?: boolean
  email_recipient?: string
  summary?: string
}

interface HistoryEntry {
  id: string
  timestamp: string
  data: AnalysisResult
}

// ---------------------------------------------------------------------------
// Markdown helpers
// ---------------------------------------------------------------------------
function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-medium">
        {part}
      </strong>
    ) : (
      part
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-1.5">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return (
            <h4 key={i} className="font-medium text-sm mt-3 mb-1">
              {line.slice(4)}
            </h4>
          )
        if (line.startsWith('## '))
          return (
            <h3 key={i} className="font-medium text-base mt-3 mb-1">
              {line.slice(3)}
            </h3>
          )
        if (line.startsWith('# '))
          return (
            <h2 key={i} className="font-medium text-lg mt-4 mb-2">
              {line.slice(2)}
            </h2>
          )
        if (line.startsWith('- ') || line.startsWith('* '))
          return (
            <li key={i} className="ml-4 list-disc text-sm font-light leading-relaxed">
              {formatInline(line.slice(2))}
            </li>
          )
        if (/^\d+\.\s/.test(line))
          return (
            <li key={i} className="ml-4 list-decimal text-sm font-light leading-relaxed">
              {formatInline(line.replace(/^\d+\.\s/, ''))}
            </li>
          )
        if (!line.trim()) return <div key={i} className="h-1" />
        return (
          <p key={i} className="text-sm font-light leading-relaxed">
            {formatInline(line)}
          </p>
        )
      })}
    </div>
  )
}

// ---------------------------------------------------------------------------
// Sample data
// ---------------------------------------------------------------------------
const SAMPLE_ANALYSIS: AnalysisResult = {
  analysis_date: '2025-02-24',
  market_sentiment: 'Cautiously Bullish -- Markets are showing strength driven by strong tech earnings, though geopolitical uncertainties keep a lid on broad-based optimism.',
  watchlist_analysis: [
    {
      ticker: 'AAPL',
      company_name: 'Apple Inc.',
      current_price: '$232.47',
      price_change: '+$3.12',
      percent_change: '+1.36%',
      premarket_price: '$233.10',
      premarket_change: '+0.27%',
      aftermarket_price: '$232.80',
      aftermarket_change: '+0.14%',
      key_news: 'Apple announces expansion of its AI features across all devices. Services revenue hits new quarterly record of $24.2B, reinforcing the company\'s pivot toward recurring revenue streams.',
      analyst_insight: 'Strong services growth and AI integration position AAPL well for the next earnings cycle. Consider accumulating on any pullback toward the 50-day moving average.',
      direction: 'up',
    },
    {
      ticker: 'TSLA',
      company_name: 'Tesla, Inc.',
      current_price: '$341.85',
      price_change: '-$8.42',
      percent_change: '-2.40%',
      premarket_price: '$338.50',
      premarket_change: '-0.98%',
      aftermarket_price: '$340.20',
      aftermarket_change: '-0.48%',
      key_news: 'Tesla faces increased competition in China as BYD unveils new autonomous driving features. European delivery numbers for Q1 come in slightly below consensus.',
      analyst_insight: 'Near-term headwinds from competition, but the autonomous driving narrative remains intact. Watch the $330 support level for potential entry.',
      direction: 'down',
    },
    {
      ticker: 'NVDA',
      company_name: 'NVIDIA Corporation',
      current_price: '$875.30',
      price_change: '+$22.65',
      percent_change: '+2.66%',
      premarket_price: '$880.00',
      premarket_change: '+0.54%',
      aftermarket_price: '$877.15',
      aftermarket_change: '+0.21%',
      key_news: 'NVIDIA unveils next-gen Blackwell Ultra GPUs with 3x inference performance. Major cloud providers announce expanded partnership commitments worth $40B+.',
      analyst_insight: 'Data center demand remains insatiable. NVDA continues to be the premier AI infrastructure play. Momentum is strong; hold positions and consider adding on volume-backed breakouts.',
      direction: 'up',
    },
  ],
  email_sent: true,
  email_recipient: 'investor@example.com',
  summary: 'Your portfolio is showing mixed signals today. AAPL and NVDA are leading with strong gains driven by AI catalysts, while TSLA faces pressure from competitive headwinds. Overall market sentiment is cautiously bullish with the S&P 500 holding near all-time highs.',
}

// ---------------------------------------------------------------------------
// Sub-components (defined above default export)
// ---------------------------------------------------------------------------

function DirectionIcon({ direction }: { direction?: string }) {
  if (direction === 'up') return <FiTrendingUp className="w-4 h-4 text-emerald-600" />
  if (direction === 'down') return <FiTrendingDown className="w-4 h-4 text-red-600" />
  return <FiMinus className="w-4 h-4 text-muted-foreground" />
}

function directionColor(direction?: string): string {
  if (direction === 'up') return 'text-emerald-600'
  if (direction === 'down') return 'text-red-600'
  return 'text-muted-foreground'
}

function StockCard({ stock }: { stock: StockItem }) {
  const [expanded, setExpanded] = useState(false)
  const color = directionColor(stock?.direction)

  return (
    <Card className="border border-border bg-card shadow-none">
      <CardContent className="p-6">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-3">
            <Badge variant="outline" className="border-border px-3 py-1 text-xs tracking-widest uppercase font-normal rounded-none">
              {stock?.ticker ?? 'N/A'}
            </Badge>
            <span className="text-sm font-light text-muted-foreground">{stock?.company_name ?? ''}</span>
          </div>
          <DirectionIcon direction={stock?.direction} />
        </div>

        <div className="flex items-baseline gap-4 mb-4">
          <span className="text-2xl font-serif font-light tracking-wide">{stock?.current_price ?? '--'}</span>
          <span className={`text-sm font-light ${color}`}>{stock?.price_change ?? ''}</span>
          <span className={`text-sm font-light ${color}`}>({stock?.percent_change ?? ''})</span>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-4">
          <div>
            <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground mb-1">Pre-Market</p>
            <p className="text-sm font-light">
              {stock?.premarket_price ?? '--'}
              {stock?.premarket_change ? <span className="text-muted-foreground ml-1">{stock.premarket_change}</span> : null}
            </p>
          </div>
          <div>
            <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground mb-1">After-Hours</p>
            <p className="text-sm font-light">
              {stock?.aftermarket_price ?? '--'}
              {stock?.aftermarket_change ? <span className="text-muted-foreground ml-1">{stock.aftermarket_change}</span> : null}
            </p>
          </div>
        </div>

        <button
          onClick={() => setExpanded(!expanded)}
          className="flex items-center gap-1.5 text-xs tracking-widest uppercase font-normal text-muted-foreground hover:text-foreground transition-colors duration-200"
        >
          {expanded ? 'Less' : 'Details'}
          {expanded ? <FiChevronUp className="w-3 h-3" /> : <FiChevronDown className="w-3 h-3" />}
        </button>

        {expanded && (
          <div className="mt-4 space-y-4">
            <Separator className="bg-border" />
            <div>
              <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground mb-2">Key News</p>
              <div className="text-sm font-light leading-relaxed">{renderMarkdown(stock?.key_news ?? '')}</div>
            </div>
            <div>
              <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground mb-2">Analyst Insight</p>
              <div className="text-sm font-light leading-relaxed">{renderMarkdown(stock?.analyst_insight ?? '')}</div>
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

function HistoryItem({ entry, onDelete }: { entry: HistoryEntry; onDelete: (id: string) => void }) {
  const [expanded, setExpanded] = useState(false)
  const stocks = Array.isArray(entry?.data?.watchlist_analysis) ? entry.data.watchlist_analysis : []
  const dateStr = entry?.data?.analysis_date ?? entry?.timestamp?.slice(0, 10) ?? ''

  return (
    <div className="border border-border bg-card p-5">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-3">
          <FiCalendar className="w-3.5 h-3.5 text-muted-foreground" />
          <span className="text-sm font-light">{dateStr}</span>
          <div className="flex gap-1.5">
            {stocks.map((s, i) => (
              <Badge key={i} variant="outline" className="border-border px-2 py-0.5 text-[10px] tracking-widest uppercase font-normal rounded-none">
                {s?.ticker ?? ''}
              </Badge>
            ))}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-xs tracking-widest uppercase font-normal text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1"
          >
            {expanded ? <FiChevronUp className="w-3 h-3" /> : <FiChevronDown className="w-3 h-3" />}
          </button>
          <button
            onClick={() => onDelete(entry.id)}
            className="text-muted-foreground hover:text-red-600 transition-colors"
          >
            <FiX className="w-3 h-3" />
          </button>
        </div>
      </div>
      {entry?.data?.market_sentiment && !expanded && (
        <p className="text-xs font-light text-muted-foreground leading-relaxed line-clamp-1">{entry.data.market_sentiment}</p>
      )}
      {expanded && (
        <div className="mt-4 space-y-3">
          <Separator className="bg-border" />
          {entry?.data?.market_sentiment && (
            <div>
              <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground mb-1">Market Sentiment</p>
              <div className="text-sm font-light leading-relaxed">{renderMarkdown(entry.data.market_sentiment)}</div>
            </div>
          )}
          {entry?.data?.summary && (
            <div>
              <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground mb-1">Summary</p>
              <div className="text-sm font-light leading-relaxed">{renderMarkdown(entry.data.summary)}</div>
            </div>
          )}
          {stocks.map((stock, i) => (
            <div key={i} className="border border-border p-4">
              <div className="flex items-center gap-2 mb-2">
                <DirectionIcon direction={stock?.direction} />
                <span className="text-xs tracking-widest uppercase font-normal">{stock?.ticker}</span>
                <span className="text-xs font-light text-muted-foreground">{stock?.company_name}</span>
                <span className={`text-xs font-light ml-auto ${directionColor(stock?.direction)}`}>
                  {stock?.current_price ?? ''} {stock?.percent_change ? `(${stock.percent_change})` : ''}
                </span>
              </div>
              {stock?.key_news && (
                <p className="text-xs font-light text-muted-foreground leading-relaxed">{stock.key_news}</p>
              )}
            </div>
          ))}
          {entry?.data?.email_sent && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <FiCheckCircle className="w-3 h-3 text-emerald-600" />
              <span className="font-light">Email sent to {entry?.data?.email_recipient ?? 'recipient'}</span>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// ---------------------------------------------------------------------------
// ErrorBoundary
// ---------------------------------------------------------------------------
class InlineErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-serif font-light mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm font-light">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground text-sm tracking-wider"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ---------------------------------------------------------------------------
// Main Page
// ---------------------------------------------------------------------------
export default function Page() {
  // --- State ---
  const [watchlist, setWatchlist] = useState<string[]>(DEFAULT_WATCHLIST)
  const [newTicker, setNewTicker] = useState('')
  const [recipientEmail, setRecipientEmail] = useState('')
  const [emailDraft, setEmailDraft] = useState('')
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [latestAnalysis, setLatestAnalysis] = useState<AnalysisResult | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [successMsg, setSuccessMsg] = useState<string | null>(null)
  const [showSample, setShowSample] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)

  // Schedule state
  const [scheduleId, setScheduleId] = useState(DEFAULT_SCHEDULE_ID)
  const [schedule, setSchedule] = useState<Schedule | null>(null)
  const [scheduleLoading, setScheduleLoading] = useState(false)
  const [scheduleError, setScheduleError] = useState<string | null>(null)
  const [logs, setLogs] = useState<ExecutionLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)

  // Settings sheet
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [savingSettings, setSavingSettings] = useState(false)
  const [settingsMsg, setSettingsMsg] = useState<string | null>(null)

  // --- Mounted flag for SSR safety ---
  const [mounted, setMounted] = useState(false)

  // --- Load from localStorage on mount ---
  useEffect(() => {
    setMounted(true)
    try {
      const savedWatchlist = localStorage.getItem(LS_WATCHLIST)
      if (savedWatchlist) {
        const parsed = JSON.parse(savedWatchlist)
        if (Array.isArray(parsed) && parsed.length > 0) setWatchlist(parsed)
      }
      const savedEmail = localStorage.getItem(LS_EMAIL)
      if (savedEmail) {
        setRecipientEmail(savedEmail)
        setEmailDraft(savedEmail)
      }
      const savedHistory = localStorage.getItem(LS_HISTORY)
      if (savedHistory) {
        const parsed = JSON.parse(savedHistory)
        if (Array.isArray(parsed)) setHistory(parsed)
      }
      const savedScheduleId = localStorage.getItem(LS_SCHEDULE_ID)
      if (savedScheduleId) setScheduleId(savedScheduleId)
    } catch {
      // ignore parse errors
    }
  }, [])

  // --- Load schedule from API on mount ---
  const loadSchedules = useCallback(async () => {
    setScheduleLoading(true)
    setScheduleError(null)
    try {
      const result = await listSchedules({ agentId: AGENT_ID })
      if (result.success && Array.isArray(result.schedules) && result.schedules.length > 0) {
        const sched = result.schedules[0]
        setSchedule(sched)
        setScheduleId(sched.id)
        try { localStorage.setItem(LS_SCHEDULE_ID, sched.id) } catch { /* */ }
      }
    } catch {
      setScheduleError('Failed to load schedule')
    }
    setScheduleLoading(false)
  }, [])

  useEffect(() => {
    loadSchedules()
  }, [loadSchedules])

  // --- Load recent logs ---
  const loadLogs = useCallback(async (sid?: string) => {
    const targetId = sid ?? scheduleId
    if (!targetId) return
    setLogsLoading(true)
    try {
      const result = await getScheduleLogs(targetId, { limit: 5 })
      if (result.success && Array.isArray(result.executions)) {
        setLogs(result.executions)
      }
    } catch {
      // silent
    }
    setLogsLoading(false)
  }, [scheduleId])

  useEffect(() => {
    if (mounted && scheduleId) loadLogs()
  }, [mounted, scheduleId, loadLogs])

  // --- Persist helpers ---
  const persistHistory = useCallback((entries: HistoryEntry[]) => {
    const trimmed = entries.slice(0, MAX_HISTORY)
    setHistory(trimmed)
    try {
      localStorage.setItem(LS_HISTORY, JSON.stringify(trimmed))
    } catch {
      // storage full
    }
  }, [])

  // --- Run analysis ---
  const runAnalysis = async () => {
    if (watchlist.length === 0) {
      setError('Please add at least one ticker to your watchlist.')
      return
    }
    setLoading(true)
    setError(null)
    setSuccessMsg(null)
    setActiveAgentId(AGENT_ID)

    let message = `Analyze the following stocks: ${watchlist.join(', ')}.`
    if (recipientEmail) {
      message += ` Send the morning briefing email to ${recipientEmail}.`
    }

    try {
      const result = await callAIAgent(message, AGENT_ID)
      if (result.success) {
        const data = result?.response?.result as AnalysisResult | undefined
        if (data) {
          setLatestAnalysis(data)
          const entry: HistoryEntry = {
            id: `${Date.now()}`,
            timestamp: new Date().toISOString(),
            data,
          }
          persistHistory([entry, ...history])
          setSuccessMsg('Analysis complete.')
        }
      } else {
        setError(result?.error ?? 'Analysis failed. Please try again.')
      }
    } catch {
      setError('Network error. Please check your connection.')
    }
    setActiveAgentId(null)
    setLoading(false)
  }

  // --- Watchlist management ---
  const addTicker = () => {
    const ticker = newTicker.trim().toUpperCase().replace(/[^A-Z]/g, '')
    if (!ticker) return
    if (watchlist.includes(ticker)) {
      setNewTicker('')
      return
    }
    const updated = [...watchlist, ticker]
    setWatchlist(updated)
    setNewTicker('')
  }

  const removeTicker = (ticker: string) => {
    setWatchlist(prev => prev.filter(t => t !== ticker))
  }

  const deleteHistoryItem = (id: string) => {
    const updated = history.filter(h => h.id !== id)
    persistHistory(updated)
  }

  // --- Save settings ---
  const saveSettings = async () => {
    setSavingSettings(true)
    setSettingsMsg(null)

    // Validate email if provided
    if (emailDraft && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailDraft)) {
      setSettingsMsg('Please enter a valid email address.')
      setSavingSettings(false)
      return
    }

    // Persist locally
    setRecipientEmail(emailDraft)
    try {
      localStorage.setItem(LS_WATCHLIST, JSON.stringify(watchlist))
      if (emailDraft) localStorage.setItem(LS_EMAIL, emailDraft)
    } catch { /* */ }

    // Sync schedule message
    if (scheduleId && watchlist.length > 0) {
      let newMessage = `Run morning stock analysis for watchlist: ${watchlist.join(', ')}.`
      if (emailDraft) {
        newMessage += ` Send the morning briefing email to ${emailDraft}.`
      }
      try {
        const result = await updateScheduleMessage(scheduleId, newMessage)
        if (result.success && result.newScheduleId) {
          setScheduleId(result.newScheduleId)
          try { localStorage.setItem(LS_SCHEDULE_ID, result.newScheduleId) } catch { /* */ }
          await loadSchedules()
          setSettingsMsg('Settings saved and schedule synced.')
        } else {
          setSettingsMsg('Settings saved locally. Schedule sync failed: ' + (result?.error ?? 'Unknown error'))
        }
      } catch {
        setSettingsMsg('Settings saved locally. Schedule sync failed.')
      }
    } else {
      setSettingsMsg('Settings saved.')
    }

    setSavingSettings(false)
  }

  // --- Schedule toggle ---
  const toggleScheduleActive = async () => {
    if (!schedule) return
    if (!schedule.is_active && !recipientEmail) {
      setScheduleError('Please configure your email address in Settings before activating the schedule.')
      return
    }
    setScheduleLoading(true)
    setScheduleError(null)
    try {
      if (schedule.is_active) {
        await pauseSchedule(schedule.id)
      } else {
        await resumeSchedule(schedule.id)
      }
      await loadSchedules()
    } catch {
      setScheduleError('Failed to toggle schedule.')
    }
    setScheduleLoading(false)
  }

  // --- Manual trigger ---
  const handleTriggerNow = async () => {
    if (!scheduleId) return
    setScheduleLoading(true)
    setScheduleError(null)
    try {
      const result = await triggerScheduleNow(scheduleId)
      if (result.success) {
        setSuccessMsg('Schedule triggered. Analysis will run shortly.')
      } else {
        setScheduleError(result?.error ?? 'Failed to trigger schedule.')
      }
    } catch {
      setScheduleError('Failed to trigger schedule.')
    }
    setScheduleLoading(false)
  }

  // --- Determine displayed analysis ---
  const displayAnalysis = showSample ? SAMPLE_ANALYSIS : latestAnalysis
  const displayStocks = Array.isArray(displayAnalysis?.watchlist_analysis) ? displayAnalysis.watchlist_analysis : []

  if (!mounted) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="w-8 h-8 border-2 border-primary border-t-transparent animate-spin mx-auto mb-4" style={{ borderRadius: '50%' }} />
          <p className="text-sm font-light text-muted-foreground tracking-wider">Loading</p>
        </div>
      </div>
    )
  }

  return (
    <InlineErrorBoundary>
      <div className="min-h-screen bg-background text-foreground">
        {/* ---- Header ---- */}
        <header className="border-b border-border">
          <div className="max-w-4xl mx-auto px-6 py-6 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-serif font-light tracking-[0.1em]">StockPulse</h1>
              <span className="text-xs tracking-widest uppercase font-normal text-muted-foreground hidden sm:inline">Morning Briefing</span>
            </div>
            <div className="flex items-center gap-4">
              {/* Sample Data Toggle */}
              <div className="flex items-center gap-2">
                <Label htmlFor="sample-toggle" className="text-xs tracking-widest uppercase font-normal text-muted-foreground cursor-pointer">
                  Sample
                </Label>
                <Switch
                  id="sample-toggle"
                  checked={showSample}
                  onCheckedChange={setShowSample}
                />
              </div>
              {/* Settings */}
              <Sheet open={settingsOpen} onOpenChange={setSettingsOpen}>
                <SheetTrigger asChild>
                  <button className="p-2 text-muted-foreground hover:text-foreground transition-colors duration-200">
                    <IoSettingsOutline className="w-5 h-5" />
                  </button>
                </SheetTrigger>
                <SheetContent className="bg-card border-l border-border w-full sm:max-w-md p-0">
                  <div className="p-6">
                    <SheetHeader className="mb-6">
                      <SheetTitle className="text-lg font-serif font-light tracking-wider">Settings</SheetTitle>
                    </SheetHeader>
                  </div>
                  <ScrollArea className="h-[calc(100vh-100px)]">
                    <div className="px-6 pb-8 space-y-8">
                      {/* Watchlist Manager */}
                      <div>
                        <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground mb-3">Watchlist</p>
                        <div className="flex gap-2 mb-3">
                          <Input
                            placeholder="e.g. GOOG"
                            value={newTicker}
                            onChange={(e) => setNewTicker(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))}
                            onKeyDown={(e) => { if (e.key === 'Enter') addTicker() }}
                            className="font-light text-sm tracking-wider uppercase bg-background border-border"
                          />
                          <Button
                            onClick={addTicker}
                            variant="outline"
                            size="sm"
                            className="border-border px-3"
                            disabled={!newTicker.trim()}
                          >
                            <FiPlus className="w-4 h-4" />
                          </Button>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {watchlist.map((ticker) => (
                            <Badge
                              key={ticker}
                              variant="outline"
                              className="border-border px-3 py-1 text-xs tracking-widest uppercase font-normal rounded-none flex items-center gap-1.5"
                            >
                              {ticker}
                              <button onClick={() => removeTicker(ticker)} className="text-muted-foreground hover:text-red-600 transition-colors">
                                <FiX className="w-3 h-3" />
                              </button>
                            </Badge>
                          ))}
                          {watchlist.length === 0 && (
                            <p className="text-xs font-light text-muted-foreground">No tickers added yet</p>
                          )}
                        </div>
                      </div>

                      <Separator className="bg-border" />

                      {/* Email Settings */}
                      <div>
                        <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground mb-3">Email Recipient</p>
                        <p className="text-xs font-light text-muted-foreground mb-2 leading-relaxed">
                          Required before activating the daily schedule. The morning briefing will be emailed to this address.
                        </p>
                        <div className="flex items-center gap-2">
                          <FiMail className="w-4 h-4 text-muted-foreground flex-shrink-0" />
                          <Input
                            type="email"
                            placeholder="your@email.com"
                            value={emailDraft}
                            onChange={(e) => setEmailDraft(e.target.value)}
                            className="font-light text-sm bg-background border-border"
                          />
                        </div>
                      </div>

                      <Separator className="bg-border" />

                      {/* Schedule Info (read-only in settings) */}
                      <div>
                        <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground mb-3">Schedule</p>
                        <div className="space-y-2 text-sm font-light">
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Frequency</span>
                            <span>{schedule?.cron_expression ? cronToHuman(schedule.cron_expression) : 'Daily at 7:00'}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Timezone</span>
                            <span>{schedule?.timezone ?? 'America/New_York'}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Status</span>
                            <Badge variant="outline" className="border-border px-2 py-0.5 text-[10px] tracking-widest uppercase font-normal rounded-none">
                              {schedule?.is_active ? 'Active' : 'Paused'}
                            </Badge>
                          </div>
                        </div>
                      </div>

                      <Separator className="bg-border" />

                      {/* Save Button */}
                      <Button
                        onClick={saveSettings}
                        disabled={savingSettings}
                        className="w-full bg-primary text-primary-foreground font-light tracking-wider"
                      >
                        {savingSettings ? (
                          <span className="flex items-center gap-2">
                            <FiRefreshCw className="w-4 h-4 animate-spin" />
                            Saving
                          </span>
                        ) : (
                          'Save Settings'
                        )}
                      </Button>
                      {settingsMsg && (
                        <p className="text-xs font-light text-muted-foreground text-center leading-relaxed">{settingsMsg}</p>
                      )}
                    </div>
                  </ScrollArea>
                </SheetContent>
              </Sheet>
            </div>
          </div>
        </header>

        {/* ---- Main Content ---- */}
        <main className="max-w-4xl mx-auto px-6 py-8 space-y-8 pb-24">
          {/* Error / Success Messages */}
          {error && (
            <div className="flex items-start gap-3 p-4 border border-red-200 bg-red-50/50">
              <FiAlertCircle className="w-4 h-4 text-red-600 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-light text-red-700">{error}</p>
              </div>
              <button onClick={() => setError(null)} className="text-red-400 hover:text-red-600 transition-colors">
                <FiX className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {successMsg && (
            <div className="flex items-start gap-3 p-4 border border-emerald-200 bg-emerald-50/50">
              <FiCheckCircle className="w-4 h-4 text-emerald-600 mt-0.5 flex-shrink-0" />
              <div className="flex-1">
                <p className="text-sm font-light text-emerald-700">{successMsg}</p>
              </div>
              <button onClick={() => setSuccessMsg(null)} className="text-emerald-400 hover:text-emerald-600 transition-colors">
                <FiX className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Schedule Status Bar */}
          <Card className="border border-border bg-card shadow-none">
            <CardContent className="p-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-2">
                    <div className={`w-2 h-2 ${schedule?.is_active ? 'bg-emerald-500' : 'bg-muted-foreground/40'}`} style={{ borderRadius: '50%' }} />
                    <span className="text-xs tracking-widest uppercase font-normal text-muted-foreground">
                      {schedule?.is_active ? 'Active' : 'Paused'}
                    </span>
                  </div>
                  <Separator orientation="vertical" className="h-4 bg-border hidden sm:block" />
                  <div className="flex items-center gap-1.5 text-xs font-light text-muted-foreground">
                    <FiClock className="w-3 h-3" />
                    <span>{schedule?.cron_expression ? cronToHuman(schedule.cron_expression) : 'Daily at 7:00'}</span>
                    <span className="opacity-60">ET</span>
                  </div>
                  {schedule?.next_run_time && (
                    <>
                      <Separator orientation="vertical" className="h-4 bg-border hidden sm:block" />
                      <span className="text-xs font-light text-muted-foreground hidden md:inline">
                        Next: {new Date(schedule.next_run_time).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleTriggerNow}
                    disabled={scheduleLoading}
                    className="border-border text-xs tracking-wider uppercase font-normal h-8"
                  >
                    <FiPlay className="w-3 h-3 mr-1" />
                    Trigger
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={toggleScheduleActive}
                    disabled={scheduleLoading}
                    className="border-border text-xs tracking-wider uppercase font-normal h-8"
                  >
                    {scheduleLoading ? (
                      <FiRefreshCw className="w-3 h-3 animate-spin" />
                    ) : schedule?.is_active ? (
                      <>
                        <FiPause className="w-3 h-3 mr-1" />
                        Pause
                      </>
                    ) : (
                      <>
                        <FiPlay className="w-3 h-3 mr-1" />
                        Activate
                      </>
                    )}
                  </Button>
                </div>
              </div>
              {scheduleError && (
                <p className="text-xs font-light text-red-600 mt-3 flex items-center gap-1.5">
                  <FiAlertCircle className="w-3 h-3 flex-shrink-0" />
                  {scheduleError}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Run Analysis CTA */}
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <Button
              onClick={runAnalysis}
              disabled={loading || watchlist.length === 0}
              className="flex-1 sm:flex-none bg-primary text-primary-foreground font-light tracking-wider h-12 px-8 text-sm"
            >
              {loading ? (
                <span className="flex items-center gap-2">
                  <FiRefreshCw className="w-4 h-4 animate-spin" />
                  Analyzing...
                </span>
              ) : (
                <span className="flex items-center gap-2">
                  <FiTrendingUp className="w-4 h-4" />
                  Run Analysis Now
                </span>
              )}
            </Button>
            <div className="flex flex-wrap gap-1.5 items-center">
              {watchlist.map((ticker) => (
                <Badge key={ticker} variant="outline" className="border-border px-3 py-1 text-xs tracking-widest uppercase font-normal rounded-none">
                  {ticker}
                </Badge>
              ))}
              {watchlist.length === 0 && (
                <span className="text-xs font-light text-muted-foreground">
                  Add tickers in settings to get started
                </span>
              )}
            </div>
          </div>

          {/* Loading State */}
          {loading && (
            <Card className="border border-border bg-card shadow-none">
              <CardContent className="p-8">
                <div className="space-y-4">
                  <div className="flex items-center gap-3 mb-6">
                    <FiRefreshCw className="w-5 h-5 animate-spin text-primary" />
                    <span className="text-sm font-light tracking-wider">Analyzing your watchlist...</span>
                  </div>
                  <div className="space-y-3">
                    <div className="animate-pulse bg-muted h-4 w-3/4" />
                    <div className="animate-pulse bg-muted h-4 w-1/2" />
                    <div className="animate-pulse bg-muted h-20 w-full" />
                    <div className="grid grid-cols-2 gap-3">
                      <div className="animate-pulse bg-muted h-24" />
                      <div className="animate-pulse bg-muted h-24" />
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          )}

          {/* Latest Analysis (Hero) */}
          {!loading && displayAnalysis && (
            <div className="space-y-6">
              {/* Analysis Header */}
              <Card className="border border-border bg-card shadow-none">
                <CardContent className="p-8">
                  <div className="flex items-start justify-between mb-6">
                    <div>
                      <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground mb-2">Analysis Date</p>
                      <h2 className="text-lg font-serif font-light tracking-wider">{displayAnalysis?.analysis_date ?? '--'}</h2>
                    </div>
                    {displayAnalysis?.email_sent && (
                      <div className="flex items-center gap-1.5 text-xs text-emerald-600">
                        <FiCheckCircle className="w-3.5 h-3.5" />
                        <span className="font-light">Email Sent</span>
                      </div>
                    )}
                  </div>

                  {/* Market Sentiment */}
                  {displayAnalysis?.market_sentiment && (
                    <div className="mb-6">
                      <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground mb-2">Market Sentiment</p>
                      <div className="border-l-2 border-primary pl-4">
                        <div className="text-sm font-light leading-relaxed">{renderMarkdown(displayAnalysis.market_sentiment)}</div>
                      </div>
                    </div>
                  )}

                  {/* Summary */}
                  {displayAnalysis?.summary && (
                    <div>
                      <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground mb-2">Summary</p>
                      <div className="text-sm font-light leading-relaxed">{renderMarkdown(displayAnalysis.summary)}</div>
                    </div>
                  )}

                  {/* Email recipient */}
                  {displayAnalysis?.email_recipient && (
                    <div className="mt-4 flex items-center gap-2 text-xs text-muted-foreground">
                      <FiMail className="w-3 h-3" />
                      <span className="font-light">Sent to {displayAnalysis.email_recipient}</span>
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* Stock Cards */}
              <div>
                <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground mb-4">Watchlist Analysis</p>
                <div className="space-y-4">
                  {displayStocks.map((stock, i) => (
                    <StockCard key={stock?.ticker ?? i} stock={stock} />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Empty State */}
          {!loading && !displayAnalysis && (
            <Card className="border border-border bg-card shadow-none">
              <CardContent className="p-12 text-center">
                <FiTrendingUp className="w-10 h-10 text-muted-foreground/30 mx-auto mb-4" />
                <h3 className="text-lg font-serif font-light tracking-wider mb-2">No Analysis Yet</h3>
                <p className="text-sm font-light text-muted-foreground leading-relaxed max-w-sm mx-auto mb-6">
                  Configure your watchlist and run your first analysis to see a detailed market briefing for your stocks.
                </p>
                <div className="flex justify-center gap-3">
                  <Button
                    variant="outline"
                    onClick={() => setSettingsOpen(true)}
                    className="border-border font-light tracking-wider text-sm"
                  >
                    <IoSettingsOutline className="w-4 h-4 mr-2" />
                    Configure Watchlist
                  </Button>
                  <Button
                    onClick={() => setShowSample(true)}
                    variant="outline"
                    className="border-border font-light tracking-wider text-sm"
                  >
                    View Sample
                  </Button>
                </div>
              </CardContent>
            </Card>
          )}

          <Separator className="bg-border" />

          {/* Execution Logs */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground">Recent Executions</p>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => loadLogs()}
                disabled={logsLoading}
                className="text-xs tracking-wider uppercase font-normal text-muted-foreground h-7 px-2"
              >
                {logsLoading ? <FiRefreshCw className="w-3 h-3 animate-spin" /> : <FiRefreshCw className="w-3 h-3" />}
              </Button>
            </div>
            {logs.length === 0 ? (
              <p className="text-xs font-light text-muted-foreground">No execution logs yet.</p>
            ) : (
              <div className="space-y-2">
                {logs.map((log) => (
                  <div key={log.id} className="flex items-center justify-between border border-border p-3 text-xs font-light">
                    <div className="flex items-center gap-2">
                      {log.success ? (
                        <FiCheckCircle className="w-3 h-3 text-emerald-600" />
                      ) : (
                        <FiAlertCircle className="w-3 h-3 text-red-600" />
                      )}
                      <span className="text-muted-foreground">
                        {new Date(log.executed_at).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <span className={log.success ? 'text-emerald-600' : 'text-red-600'}>
                      {log.success ? 'Success' : 'Failed'}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <Separator className="bg-border" />

          {/* Analysis History */}
          <div>
            <div className="flex items-center justify-between mb-4">
              <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground">Analysis History</p>
              {history.length > 0 && (
                <span className="text-xs font-light text-muted-foreground">{history.length} {history.length === 1 ? 'entry' : 'entries'}</span>
              )}
            </div>
            {history.length === 0 ? (
              <p className="text-xs font-light text-muted-foreground leading-relaxed">
                Past analyses will appear here after you run your first analysis.
              </p>
            ) : (
              <div className="space-y-3">
                {history.map((entry) => (
                  <HistoryItem key={entry.id} entry={entry} onDelete={deleteHistoryItem} />
                ))}
              </div>
            )}
          </div>

          <Separator className="bg-border" />

          {/* Agent Info */}
          <Card className="border border-border bg-card shadow-none">
            <CardContent className="p-5">
              <p className="text-xs tracking-widest uppercase font-normal text-muted-foreground mb-3">System</p>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-2 h-2 ${activeAgentId === AGENT_ID ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`} style={{ borderRadius: '50%' }} />
                  <div>
                    <p className="text-sm font-light">Stock Analysis Agent</p>
                    <p className="text-xs text-muted-foreground font-light">Perplexity sonar-pro | Real-time market data | Gmail integration</p>
                  </div>
                </div>
                <Badge variant="outline" className="border-border px-2 py-0.5 text-[10px] tracking-widest uppercase font-normal rounded-none">
                  {activeAgentId === AGENT_ID ? 'Active' : 'Ready'}
                </Badge>
              </div>
            </CardContent>
          </Card>
        </main>
      </div>
    </InlineErrorBoundary>
  )
}
