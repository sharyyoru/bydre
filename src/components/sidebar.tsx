"use client"

import { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import { useParams, usePathname } from "next/navigation"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Separator } from "@/components/ui/separator"
import {
  LayoutDashboard,
  Camera,
  FileText,
  CheckSquare,
  Plus,
  Users,
  ChevronsLeft,
  ChevronsRight,
  Wrench,
  ListTodo,
  Radar,
  Plug,
  Compass,
  Clapperboard,
  Sparkles,
  Bot,
  CalendarClock,
  Palette,
  Shield,
  FileSpreadsheet,
  Target,
  BarChart3,
  Bitcoin,
  Megaphone,
  Building2,
  MonitorPlay,
} from "lucide-react"
import { toast } from "sonner"

type Board = {
  id: string
  name: string
  type: "shoots" | "content" | "tasks"
}

const boardIcon = (type: string) => {
  switch (type) {
    case "shoots":
      return <Camera className="h-4 w-4" />
    case "content":
      return <FileText className="h-4 w-4" />
    case "tasks":
      return <CheckSquare className="h-4 w-4" />
    default:
      return <CheckSquare className="h-4 w-4" />
  }
}

export function Sidebar({ mobile, collapsed = false, onToggle }: { mobile?: boolean; collapsed?: boolean; onToggle?: () => void }) {
  const pathname = usePathname()
  const params = useParams()
  const workspaceId = params.id as string | undefined
  const boardId = params.boardId as string | undefined
  const [boards, setBoards] = useState<Board[]>([])
  const [workspaceName, setWorkspaceName] = useState("DreHomes")
  const [isAdmin, setIsAdmin] = useState(false)
  const [seiLeadsCount, setSeiLeadsCount] = useState(0)
  const [modonLeadsCount, setModonLeadsCount] = useState(0)

  useEffect(() => {
    const supabase = createClient()
    const fetchData = async () => {
      const { data: workspace } = await supabase
        .from("workspaces")
        .select("id, name")
        .limit(1)
        .single()

      if (workspace) {
        setWorkspaceName((workspace as { name: string }).name)
        
        // Check if current user is admin
        const { data: authData } = await supabase.auth.getUser()
        if (authData.user) {
          const { data: membership } = await supabase
            .from("workspace_members")
            .select("role")
            .eq("workspace_id", workspace.id)
            .eq("user_id", authData.user.id)
            .maybeSingle()
          setIsAdmin(membership?.role === "admin")
        }
      }

      const { data, error } = await supabase
        .from("boards")
        .select("id, name, type")
        .order("position", { ascending: true })

      if (error) {
        toast.error("Failed to load boards")
        return
      }

      setBoards((data as Board[]) || [])
    }

    fetchData()
  }, [])

  // Fetch SEI leads count and poll every 60 seconds
  useEffect(() => {
    const fetchSeiLeadsCount = async () => {
      try {
        const response = await fetch("/api/sei-leads/count")
        const data = await response.json()
        if (data.count !== undefined) {
          setSeiLeadsCount(data.count)
        }
      } catch (error) {
        console.error("Failed to fetch SEI leads count:", error)
      }
    }

    fetchSeiLeadsCount()
    const interval = setInterval(fetchSeiLeadsCount, 60000)
    return () => clearInterval(interval)
  }, [])

  // Fetch Modon leads count and poll every 60 seconds
  useEffect(() => {
    const fetchModonLeadsCount = async () => {
      try {
        const response = await fetch("/api/modon-leads/count")
        const data = await response.json()
        if (data.count !== undefined) {
          setModonLeadsCount(data.count)
        }
      } catch (error) {
        console.error("Failed to fetch Modon leads count:", error)
      }
    }

    fetchModonLeadsCount()
    const interval = setInterval(fetchModonLeadsCount, 60000)
    return () => clearInterval(interval)
  }, [])

  return (
    <aside className={`flex-col ${mobile || !collapsed ? "w-64" : "w-16"} h-screen bg-[#0A1628] text-white border-r border-white/10 z-40 transition-[width] ${
      mobile ? "flex" : "hidden lg:flex fixed left-0 top-0"
    }`}>
      <div className={`${collapsed && !mobile ? "px-2 py-4" : "p-5"} flex flex-col items-center text-center`}>
        {collapsed && !mobile ? (
          <Image
            src="/square.png"
            alt="DreHomes"
            width={40}
            height={40}
            className="h-10 w-10 rounded-full bg-white object-cover object-center"
            priority
          />
        ) : (
          <Image
            src="/dre-logo.png"
            alt="DreHomes"
            width={120}
            height={120}
            className="w-[120px] h-auto rounded-xl bg-white mb-3 object-contain"
            priority
          />
        )}
        {(!collapsed || mobile) && <p className="text-xs text-white/60">{workspaceName}</p>}
        {!mobile && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onToggle}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="mt-3 h-8 w-8 rounded-full text-white/70 hover:bg-white/10 hover:text-white"
          >
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <ChevronsLeft className="h-4 w-4" />}
          </Button>
        )}
      </div>

      <Separator className="bg-white/10" />

      <ScrollArea className="flex-1 px-3 py-4">
        <nav className="space-y-1">
          <Link href="/dashboard">
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname === "/dashboard" ? "bg-white/10 text-white" : ""
              }`}
            >
              <LayoutDashboard className="h-4 w-4" />
              {!collapsed && "Dashboard"}
            </Button>
          </Link>

          <Button asChild variant="ghost" className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${pathname === "/dashboard/leads" ? "bg-white/10 text-white" : ""}`}>
            <Link href="/dashboard/leads" title="Landing Leads" aria-current={pathname === "/dashboard/leads" ? "page" : undefined}>
              <Users className="h-4 w-4" />
              <span className={collapsed && !mobile ? "sr-only" : ""}>Landing Leads</span>
            </Link>
          </Button>

          <Link href={`/workspace/${workspaceId || "drehomes"}/users`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/users") ? "bg-white/10 text-white" : ""
              }`}
            >
              <Users className="h-4 w-4" />
              {!collapsed && "Users"}
            </Button>
          </Link>

          <Link href={`/workspace/${workspaceId || "drehomes"}/my-tasks`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/my-tasks") ? "bg-white/10 text-white" : ""
              }`}
            >
              <ListTodo className="h-4 w-4" />
              {!collapsed && "My Tasks"}
            </Button>
          </Link>

          <Link href={`/workspace/${workspaceId || "drehomes"}/strategy`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/strategy") ? "bg-white/10 text-white" : ""
              }`}
            >
              <Compass className="h-4 w-4" />
              {!collapsed && "Strategy"}
            </Button>
          </Link>

          {!collapsed && <p className="text-xs font-semibold text-white/40 uppercase tracking-wider px-3 mt-6 mb-2">Intelligence</p>}

          <Link href={`/workspace/${workspaceId || "drehomes"}/social-monitor`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/social-monitor") ? "bg-white/10 text-white" : ""
              }`}
            >
              <Radar className="h-4 w-4" />
              {!collapsed && "Social Monitor"}
            </Button>
          </Link>

          <Link href={`/workspace/${workspaceId || "drehomes"}/reels`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/reels") ? "bg-white/10 text-white" : ""
              }`}
            >
              <Clapperboard className="h-4 w-4" />
              {!collapsed && "Reels Amplification"}
            </Button>
          </Link>

          <Link href={`/workspace/${workspaceId || "drehomes"}/ad-simulation`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/ad-simulation") ? "bg-white/10 text-white" : ""
              }`}
            >
              <Target className="h-4 w-4" />
              {!collapsed && "Ad Simulation"}
            </Button>
          </Link>

          <Link href={`/workspace/${workspaceId || "drehomes"}/leads-report`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/leads-report") ? "bg-white/10 text-white" : ""
              }`}
            >
              <BarChart3 className="h-4 w-4" />
              {!collapsed && "Leads Report"}
            </Button>
          </Link>

          <Link href={`/workspace/${workspaceId || "drehomes"}/sei-ads`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/sei-ads") ? "bg-white/10 text-white" : ""
              }`}
            >
              <Megaphone className="h-4 w-4" />
              {!collapsed && "SEI Saadiyat Ads"}
              {!collapsed && seiLeadsCount > 0 && (
                <span className="ml-auto bg-red-500 text-white text-xs font-bold rounded-full h-5 min-w-[20px] px-1 flex items-center justify-center">
                  {seiLeadsCount > 99 ? "99+" : seiLeadsCount}
                </span>
              )}
              {collapsed && seiLeadsCount > 0 && (
                <span className="absolute top-0 right-0 bg-red-500 text-white text-[10px] font-bold rounded-full h-4 min-w-[16px] px-0.5 flex items-center justify-center">
                  {seiLeadsCount > 9 ? "9+" : seiLeadsCount}
                </span>
              )}
            </Button>
          </Link>

          <Link href={`/workspace/${workspaceId || "drehomes"}/modon-leads`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/modon-leads") ? "bg-white/10 text-white" : ""
              }`}
            >
              <Building2 className="h-4 w-4" />
              {!collapsed && "Modon Wadeem"}
              {!collapsed && modonLeadsCount > 0 && (
                <span className="ml-auto bg-blue-600 text-white text-xs font-bold rounded-full h-5 min-w-[20px] px-1 flex items-center justify-center">
                  {modonLeadsCount > 99 ? "99+" : modonLeadsCount}
                </span>
              )}
              {collapsed && modonLeadsCount > 0 && (
                <span className="absolute top-0 right-0 bg-blue-600 text-white text-[10px] font-bold rounded-full h-4 min-w-[16px] px-0.5 flex items-center justify-center">
                  {modonLeadsCount > 9 ? "9+" : modonLeadsCount}
                </span>
              )}
            </Button>
          </Link>

          <Link href="/drecrypto">
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/drecrypto") ? "bg-white/10 text-white" : ""
              }`}
            >
              <Bitcoin className="h-4 w-4" />
              {!collapsed && "DreCrypto"}
            </Button>
          </Link>

          <Link href={`/workspace/${workspaceId || "drehomes"}/api-settings`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/api-settings") ? "bg-white/10 text-white" : ""
              }`}
            >
              <Plug className="h-4 w-4" />
              {!collapsed && "API Settings"}
            </Button>
          </Link>

          {!collapsed && <p className="text-xs font-semibold text-white/40 uppercase tracking-wider px-3 mt-6 mb-2">Tools</p>}

          <Link href={`/workspace/${workspaceId || "drehomes"}/tools/collage-maker`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/tools/collage-maker") ? "bg-white/10 text-white" : ""
              }`}
            >
              <Wrench className="h-4 w-4" />
              {!collapsed && "Collage Maker"}
            </Button>
          </Link>

          <Link href={`/workspace/${workspaceId || "drehomes"}/creative-studio`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/creative-studio") ? "bg-white/10 text-white" : ""
              }`}
            >
              <Palette className="h-4 w-4" />
              {!collapsed && "Creative Studio"}
            </Button>
          </Link>

          <Link href={`/workspace/${workspaceId || "drehomes"}/compliance`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/compliance") ? "bg-white/10 text-white" : ""
              }`}
            >
              <Shield className="h-4 w-4" />
              {!collapsed && "QR Compliance"}
            </Button>
          </Link>

          <Link href={`/workspace/${workspaceId || "drehomes"}/veo-studio`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/veo-studio") ? "bg-white/10 text-white" : ""
              }`}
            >
              <Sparkles className="h-4 w-4" />
              {!collapsed && "Veo Studio"}
            </Button>
          </Link>

          <Link href={`/workspace/${workspaceId || "drehomes"}/video-studio`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/video-studio") ? "bg-white/10 text-white" : ""
              }`}
            >
              <MonitorPlay className="h-4 w-4" />
              {!collapsed && "Video Studio"}
            </Button>
          </Link>

          <Link href={`/workspace/${workspaceId || "drehomes"}/dreagent`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/dreagent") ? "bg-white/10 text-white" : ""
              }`}
            >
              <Bot className="h-4 w-4" />
              {!collapsed && "DreAgent"}
            </Button>
          </Link>

          {!collapsed && <p className="text-xs font-semibold text-white/40 uppercase tracking-wider px-3 mt-6 mb-2">People</p>}

          <Link href={`/workspace/${workspaceId || "drehomes"}/attendance`}>
            <Button
              variant="ghost"
              className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                pathname.includes("/attendance") ? "bg-white/10 text-white" : ""
              }`}
            >
              <CalendarClock className="h-4 w-4" />
              {!collapsed && "Attendance"}
            </Button>
          </Link>

          {isAdmin && (
            <Link href={`/workspace/${workspaceId || "drehomes"}/owner-sheets`}>
              <Button
                variant="ghost"
                className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                  pathname.includes("/owner-sheets") ? "bg-white/10 text-white" : ""
                }`}
              >
                <FileSpreadsheet className="h-4 w-4" />
                {!collapsed && "Owner Sheets"}
              </Button>
            </Link>
          )}

          {!collapsed && <p className="text-xs font-semibold text-white/40 uppercase tracking-wider px-3 mt-6 mb-2">Boards</p>}

          {boards.map((board) => {
            const isActive = workspaceId && boardId === board.id
            return (
              <Link
                key={board.id}
                href={`/workspace/${workspaceId || "drehomes"}/board/${board.id}`}
              >
                <Button
                  variant="ghost"
                  className={`w-full justify-start gap-3 text-white/80 hover:bg-white/10 hover:text-white ${
                    isActive ? "bg-white/10 text-white" : ""
                  }`}
                >
                  {boardIcon(board.type)}
                  {!collapsed && board.name}
                </Button>
              </Link>
            )
          })}

          <Button
            variant="ghost"
            className="w-full justify-start gap-3 text-white/60 hover:bg-white/10 hover:text-white mt-2"
            disabled
          >
            <Plus className="h-4 w-4" />
            {!collapsed && "Add board"}
          </Button>
        </nav>
      </ScrollArea>

      {!collapsed && <div className="p-4 border-t border-white/10"><p className="text-xs text-white/40">ByDre v0.1 — DreHomes</p></div>}
    </aside>
  )
}
