/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
/**
 * LobeHub Icon Loader
 * Dynamically load and render icons from @lobehub/icons
 *
 * Supports:
 * - Basic: "OpenAI", "OpenAI.Color"
 * - Chained properties: "OpenAI.Avatar.type={'platform'}"
 * - Size parameter: getLobeIcon("OpenAI", 20)
 */
import {
  lazy,
  Suspense,
  type ComponentType,
  type LazyExoticComponent,
  type ReactNode,
} from 'react'

import sglangLogo from '@/assets/brand-icons/sglang.svg'
import { IconSub2api } from '@/assets/custom/icon-sub2api'
import { IconWan } from '@/assets/custom/icon-wan'

const CUSTOM_ICONS: Record<string, ComponentType<{ size?: number }>> = {
  SGLang: (props) => (
    <img
      src={sglangLogo}
      alt=''
      aria-hidden='true'
      width={props.size ?? 20}
      height={props.size ?? 20}
      className='object-contain'
    />
  ),
  Sub2API: IconSub2api,
  Wan: IconWan,
}

/* Provider catalog flags.
 *
 * `@lobehub/icons/es/toc.json` (≈103 KiB) only answers two questions per
 * provider: "which of the eight variants does it publish?" and "does it have a
 * brand-colour variant?". Importing it statically pulled the whole metadata
 * blob into the first-paint chunk, so the same facts are encoded below as one
 * bit per variant (`id:mask`, 340 providers, ≈4 KiB):
 *
 *   bit 1 = Avatar, 2 = Brand, 4 = BrandColor, 8 = Color,
 *   bit 16 = Combine, 32 = Text, 64 = TextCn, 128 = TextColor
 *
 * Regenerate the table from `@lobehub/icons/es/toc.json` when upgrading the
 * package; development builds warn when it no longer covers every provider.
 */
const ICON_FLAG_TABLE =
  'Ace:49,Adobe:57,AdobeFirefly:57,AgentVoice:57,AgnesAI:49,Agui:49,Ai2:57,Ai21:55,' +
  'Ai302:57,Ai360:57,AiHubMix:57,AiMass:57,AionLabs:57,AirJelly:57,AiStudio:49,AkashChat:57,' +
  'AlephAlpha:49,Alibaba:109,AlibabaCloud:121,AMDRadeonCloud:57,Amp:57,Anspire:185,AntGroup:109,Anthropic:33,' +
  'Antigravity:57,Anyscale:57,Apertis:57,Apple:49,Arcee:57,AskVerdict:57,AssemblyAI:57,AtlasCloud:49,' +
  'Automatic:57,Aws:61,Aya:57,Azure:57,AzureAI:57,BAAI:49,Baichuan:57,Baidu:109,' +
  'BaiduCloud:57,Bailian:57,Baseten:49,Bedrock:57,Bfl:49,Bilibili:57,BilibiliIndex:49,Bing:57,' +
  'Bocha:57,Brave:57,BriaAI:57,Browserless:49,BurnCloud:57,ByteDance:109,CapCut:49,CelestoAI:57,' +
  'CentML:61,Cerebras:61,ChatGLM:57,CherryStudio:57,Chutes:49,Civitai:185,Claude:57,ClaudeCode:57,' +
  'Cline:49,Clipdrop:49,Cloudflare:57,CodeBuddy:57,CodeFlicker:57,CodeGeeX:57,Codex:57,CogVideo:57,' +
  'CogView:57,Cohere:57,Colab:57,CometAPI:57,ComfyUI:57,CommandA:57,CommandCode:57,Copilot:57,' +
  'CopilotKit:57,Coqui:57,Coze:49,CrewAI:63,Crusoe:57,Cursor:49,CyberCut:49,Dalle:57,' +
  'Dbrx:61,Decart:57,DeepAI:49,DeepCogito:57,DeepInfra:57,DeepL:57,DeepMind:57,DeepSeek:57,' +
  'Devin:57,Dify:185,DigitalOcean:49,Doc2X:57,DocSearch:57,Dolphin:49,DotsStudio:49,Doubao:57,' +
  'DreamMachine:49,ElevenLabs:49,ElevenX:49,EssentialAI:57,Exa:57,Fal:57,FastGPT:57,Featherless:57,' +
  'Figma:57,Firecrawl:57,Fireworks:57,FishAudio:49,Flora:49,Flowith:49,Flux:49,Friendli:49,' +
  'Gemini:57,GeminiCLI:57,Gemma:57,GiteeAI:49,Github:49,GithubCopilot:49,Glama:49,Glif:33,' +
  'GLMV:57,GmiCloud:49,Google:13,GoogleCloud:13,Goose:49,Gradio:57,Greptile:57,Grok:49,' +
  'Groq:49,Hailuo:57,Haiper:49,HappyHorse:49,Hedra:49,HermesAgent:49,Higress:185,Huawei:121,' +
  'HuaweiCloud:121,HuggingFace:57,Hunyuan:57,Hyperbolic:57,IBM:49,Ideogram:49,IFlyTekCloud:57,Inception:49,' +
  'Inceptron:57,Inference:49,Infermatic:57,Infinigence:121,Inflection:49,InternLM:57,IoNet:49,Jimeng:57,' +
  'Jina:33,Junie:57,Kagi:49,KiloCode:49,Kimi:57,Kiro:57,Kling:57,Kluster:57,' +
  'Kolors:57,Krea:49,KwaiKAT:177,Kwaipilot:57,Lambda:49,LangChain:57,Langfuse:57,LangGraph:57,' +
  'LangSmith:57,LeptonAI:57,LG:57,Lightricks:49,Liquid:49,LiveKit:57,LlamaIndex:57,LLaVA:57,' +
  'LlmApi:57,LmStudio:49,LobeHub:57,LongCat:57,Lovable:57,Lovart:49,Luma:57,Magic:49,' +
  'Make:57,Manus:49,Mastra:49,MCP:49,McpSo:57,Menlo:57,Meshy:57,Meta:61,' +
  'MetaAI:57,MetaGPT:49,Microsoft:57,Midjourney:49,Minimax:57,Mistral:57,ModelScope:57,Monica:57,' +
  'Moonshot:49,Morph:57,Moxt:57,MyShell:57,N8n:57,NanoBanana:57,Nebius:33,NewAPI:57,' +
  'Nextbit:57,NotebookLM:49,Notion:49,NousResearch:49,Nova:57,NovelAI:49,Novita:57,NPLCloud:57,' +
  'Nvidia:57,Obsidian:57,Ollama:49,OpenAI:49,OpenChat:57,OpenClaw:57,OpenCode:49,OpenHands:57,' +
  'OpenHuman:49,OpenRouter:57,OpenWebUI:49,PaLM:57,Parasail:49,Perceptron:49,Perplexity:57,Phala:57,' +
  'Phidata:57,Phind:49,Pi:49,Pika:49,PixVerse:57,Player2:57,Poe:57,Pollinations:49,' +
  'Poolside:57,PPIO:121,PrunaAI:57,PydanticAI:57,Qingyan:57,Qiniu:57,Qoder:57,Qwen:57,' +
  'Railway:49,Recraft:49,Reka:49,Relace:49,Replicate:1,Replit:57,Reve:49,RooCode:49,' +
  'RSSHub:57,Runway:49,Rwkv:57,Sakana:57,SambaNova:57,Search1API:57,SearchApi:49,SearXNG:57,' +
  'SenseNova:61,SiliconCloud:57,SillyTavern:57,Skywork:57,Slock:49,Smithery:57,Snowflake:57,SophNet:57,' +
  'Sora:57,Spark:57,SpeedAI:57,Stability:61,StateCloud:57,Stepfun:49,Straico:57,StreamLake:57,' +
  'SubModel:57,Suno:49,Sync:49,Targon:57,Tavily:57,Tencent:109,TencentCloud:57,Tiangong:57,' +
  'TII:57,Together:57,TopazLabs:49,Trae:57,Tripo:57,TuriX:49,Udio:57,UnionAlpha:57,' +
  'Unsloth:57,Unstructured:57,Upstage:57,V0:1,VectorizerAI:49,Venice:57,Vercel:49,VertexAI:57,' +
  'Vidu:57,Viggle:49,Vllm:57,Volcengine:57,Voyage:41,Wafer:49,Wandb:57,WaveSpeed:49,' +
  'Wenxin:57,Windsurf:49,WorkersAI:57,WorldRouter:49,XAI:49,XiaomiMiMo:33,Xinference:57,Xpay:57,' +
  'Xuanyuan:57,Yandex:33,Yi:57,YouMind:49,Yuanbao:57,ZAI:49,Zapier:57,Zeabur:57,' +
  'Zencoder:57,ZenMux:49,ZeroOne:57,Zhipu:57'

const ICON_FLAGS = new Map<string, number>()
for (const entry of ICON_FLAG_TABLE.split(',')) {
  const separator = entry.indexOf(':')
  if (separator === -1) continue
  ICON_FLAGS.set(entry.slice(0, separator), Number(entry.slice(separator + 1)))
}

const ICON_VARIANTS = {
  Avatar: 1,
  Brand: 2,
  BrandColor: 4,
  Color: 8,
  Combine: 16,
  Text: 32,
  TextCn: 64,
  TextColor: 128,
} as const

const BRAND_COLOR_FLAG = ICON_VARIANTS.Color
const LAZY_ICONS = new Map<
  string,
  LazyExoticComponent<ComponentType<Record<string, unknown>>>
>()

function renderLobeIconFallback(
  name: string,
  size: number | string
): ReactNode {
  return (
    <div
      className='bg-muted text-muted-foreground flex items-center justify-center rounded-full text-xs font-medium'
      style={{ width: size, height: size }}
    >
      {name.charAt(0).toUpperCase() || '?'}
    </div>
  )
}

/**
 * Parse a property value from string to appropriate type
 * @param raw - Raw string value
 * @returns Parsed value (boolean, number, or string)
 */
function parseValue(raw: string | undefined | null): string | number | boolean {
  if (raw == null) return true

  let v = String(raw).trim()

  // Remove curly braces
  if (v.startsWith('{') && v.endsWith('}')) {
    v = v.slice(1, -1).trim()
  }

  // Remove quotes
  if (
    (v.startsWith('"') && v.endsWith('"')) ||
    (v.startsWith("'") && v.endsWith("'"))
  ) {
    return v.slice(1, -1)
  }

  // Boolean
  if (v === 'true') return true
  if (v === 'false') return false

  // Number
  if (/^-?\d+(?:\.\d+)?$/.test(v)) return Number(v)

  // Return as string
  return v
}

function getVariantFlag(variant: string | undefined): number | undefined {
  if (!variant) return undefined
  return (ICON_VARIANTS as Record<string, number | undefined>)[variant]
}

/**
 * Get LobeHub icon component by name
 * @param iconName - Icon name/description (e.g., "OpenAI", "OpenAI.Color", "Claude.Avatar")
 * @param size - Icon size (default: 20)
 * @returns Icon component or fallback
 *
 * @example
 * getLobeIcon("OpenAI", 24)
 * getLobeIcon("OpenAI.Color", 20)
 * getLobeIcon("Claude.Avatar.type={'platform'}", 32)
 */
export function getLobeIcon(
  iconName: string | undefined | null,
  size: number = 20
): ReactNode {
  const trimmedName = typeof iconName === 'string' ? iconName.trim() : ''
  const fallback = renderLobeIconFallback(trimmedName, size)
  if (!trimmedName) return fallback

  const segments = trimmedName.split('.')
  const baseKey = segments[0]
  const CustomIcon = CUSTOM_ICONS[baseKey]
  if (CustomIcon) return <CustomIcon size={size} />

  const iconFlags = ICON_FLAGS.get(baseKey)
  if (iconFlags === undefined) return fallback

  const requestedVariant = segments[1]
  const requestedFlag = getVariantFlag(requestedVariant)
  let variant: string =
    requestedFlag !== undefined && (iconFlags & requestedFlag) !== 0
      ? (requestedVariant as string)
      : 'Mono'
  // These published variants are not represented by the package's toc flags.
  if (
    (baseKey === 'Gemma' && segments[1] === 'Simple') ||
    (baseKey === 'LobeHub' && segments[1] === 'Morden')
  ) {
    variant = segments[1]
  }
  const propStartIndex =
    segments.length > 1 && /^[A-Z]/.test(segments[1]) ? 2 : 1
  const cacheKey = `${baseKey}.${variant}`
  let IconComponent = LAZY_ICONS.get(cacheKey)
  if (!IconComponent) {
    // Load the selected SVG variant, avoiding the brand index's Avatar/UI dependencies.
    // Rspack applies webpackInclude before normalizing Windows path separators.
    IconComponent = lazy(() =>
      import(
        /* webpackInclude: /[\\/]components[\\/](Mono|Avatar|Brand|BrandColor|Color|Combine|Text|TextCn|TextColor|Simple|Morden)\.js$/ */
        `@lobehub/icons/es/${baseKey}/components/${variant}.js`
      ).catch(() => ({
        default: (props: Record<string, unknown>) =>
          renderLobeIconFallback(
            baseKey,
            typeof props.size === 'number' || typeof props.size === 'string'
              ? props.size
              : 20
          ),
      }))
    )
    LAZY_ICONS.set(cacheKey, IconComponent)
  }

  // Parse chained properties (e.g., "type={'platform'}", "shape='square'")
  const props: Record<string, string | number | boolean> = {}

  for (let i = propStartIndex; i < segments.length; i++) {
    const seg = segments[i]
    if (!seg) continue

    const eqIdx = seg.indexOf('=')
    if (eqIdx === -1) {
      props[seg.trim()] = true
      continue
    }

    const key = seg.slice(0, eqIdx).trim()
    const valRaw = seg.slice(eqIdx + 1).trim()
    props[key] = parseValue(valRaw)
  }

  // Set size if not explicitly specified in the string
  if (props.size == null && size != null) {
    props.size = size
  }

  return (
    <Suspense
      fallback={renderLobeIconFallback(
        baseKey,
        typeof props.size === 'number' || typeof props.size === 'string'
          ? props.size
          : size
      )}
    >
      <IconComponent {...props} />
    </Suspense>
  )
}

// The selector uses the same installed icon registry as the renderer.
export function getLobeIconNames(): string[] {
  const names: string[] = []
  for (const [iconId, iconFlags] of ICON_FLAGS) {
    names.push(iconId)
    if ((iconFlags & BRAND_COLOR_FLAG) !== 0) {
      names.push(`${iconId}.Color`)
    }
  }
  return [...new Set([...names, ...Object.keys(CUSTOM_ICONS)])].sort()
}

// Development-only guard: the flag table is generated from the installed
// package, so a major upgrade that adds providers should not silently fall back
// to letter avatars. The import below is dead code in production builds.
if (import.meta.env.DEV) {
  void import('@lobehub/icons/es/toc')
    .then(({ toc }) => {
      const missing = toc
        .filter((icon) => !ICON_FLAGS.has(icon.id))
        .map((icon) => icon.id)
      if (missing.length === 0) return
      console.warn(
        `[lobe-icon] ICON_FLAG_TABLE is missing ${missing.length} provider icon(s) shipped by @lobehub/icons: ${missing
          .slice(0, 5)
          .join(', ')}. Regenerate the table from @lobehub/icons/es/toc.json.`
      )
    })
    .catch(() => {
      /* the catalog is optional outside the dev guard */
    })
}
