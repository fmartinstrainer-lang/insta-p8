import { type NextRequest, NextResponse } from "next/server"
import { getSupabaseServerClient } from "@/lib/supabase-server"
import { sendTextDM, sleep } from "@/lib/instagram-api"

/**
 * POST /api/clara/send
 * A Clara da nuvem (ou a cotação ao vivo) manda uma resposta ao Direct de um cliente.
 * Protegida pela chave CLARA_KEY (Authorization: Bearer). Corpo: { id, mensagens: string[] }
 */
export async function POST(request: NextRequest) {
  const key = process.env.CLARA_KEY || ""
  if (!key || request.headers.get("authorization") !== `Bearer ${key}`) {
    return NextResponse.json({ error: "Não autorizado" }, { status: 403 })
  }
  let body: any
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: "JSON inválido" }, { status: 400 })
  }
  const id = String(body?.id || "").trim()
  const mensagens: string[] = (Array.isArray(body?.mensagens) ? body.mensagens : [])
    .filter((m: unknown) => typeof m === "string" && m.trim())
    .slice(0, 4)
  if (!id || mensagens.length === 0) return NextResponse.json({ error: "id e mensagens" }, { status: 400 })

  const supabase = await getSupabaseServerClient()
  const { data: conv } = await supabase
    .from("conversations")
    .select("id, user_id")
    .eq("recipient_id", id)
    .order("last_message_at", { ascending: false })
    .limit(1)
    .single()
  if (!conv) return NextResponse.json({ error: "Conversa não encontrada" }, { status: 404 })
  const { data: user } = await supabase
    .from("users")
    .select("id, access_token, username, business_account_id")
    .eq("id", conv.user_id)
    .single()
  if (!user?.access_token) return NextResponse.json({ error: "Conta não encontrada" }, { status: 404 })

  let enviados = 0
  for (const texto of mensagens) {
    const result = await sendTextDM(user.access_token, { id }, texto.slice(0, 1000))
    if (!result?.ok) {
      console.error("[clara/send] falha no envio", JSON.stringify(result).slice(0, 200))
      break
    }
    enviados++
    try {
      await supabase.from("messages").insert({
        id: `mid_clara_${Date.now()}_${Math.random()}`,
        conversation_id: conv.id,
        user_id: user.id,
        sender_id: user.business_account_id,
        sender_username: user.username,
        content: texto,
        is_from_instagram: false,
      })
    } catch (e) {
      console.error("[clara/send] falha ao salvar", e)
    }
    await sleep(600)
  }
  return NextResponse.json({ enviados }, { status: enviados ? 200 : 502 })
}
