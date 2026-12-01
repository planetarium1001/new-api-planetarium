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
 * Ambient canvas refs shared between a layout and one of its pages.
 *
 * The shared backdrop is a layout-owned singleton: `AuthenticatedLayout` and
 * `PublicLayout` each render exactly one `<AmbientBackground>` and therefore own
 * the only canvas pair in the document (PRD ac-1). Pages never mount a second
 * backdrop; when a page needs to drive motion on those canvases — the landing
 * hero is the only consumer today — it reads the refs from this context and
 * hands them to its own engine.
 *
 * The module deliberately lives next to `components/ambient` rather than inside
 * it: the ambient package is the engine, while this file is the layout↔page
 * wiring contract. It depends on React only.
 *
 * Render without a provider (unit tests, isolated stories) yields detached refs
 * whose `current` is always `null`, so consumers keep their resting state
 * instead of crashing or starting a second engine.
 */
import {
  createContext,
  useContext,
  useMemo,
  type ReactNode,
  type RefObject,
} from 'react'

/** Ref to one of the backdrop canvases rendered by the layout. */
export type AmbientCanvasRef = RefObject<HTMLCanvasElement | null>

export interface AmbientCanvasRefs {
  /** Star-dust layer canvas (`[data-ambient-dust]`). */
  dustCanvasRef: AmbientCanvasRef
  /** Half-resolution ink layer canvas (`[data-ambient-ink]`). */
  inkCanvasRef: AmbientCanvasRef
}

/**
 * Refs for consumers outside an ambient layout.
 *
 * They are never attached to a DOM node, so `current` stays `null` and every
 * consumer degrades to a static rendition.
 */
const DETACHED_AMBIENT_CANVASES: AmbientCanvasRefs = {
  dustCanvasRef: { current: null },
  inkCanvasRef: { current: null },
}

const AmbientCanvasContext = createContext<AmbientCanvasRefs>(
  DETACHED_AMBIENT_CANVASES
)

export interface AmbientCanvasProviderProps {
  dustCanvasRef: AmbientCanvasRef
  inkCanvasRef: AmbientCanvasRef
  children: ReactNode
}

/**
 * Publish the layout-owned canvas pair to the page subtree.
 *
 * The refs themselves must be stable (created with `useRef` by the layout); the
 * provider only memoizes the wrapper object so page re-renders never see a new
 * context value.
 */
export function AmbientCanvasProvider(props: AmbientCanvasProviderProps) {
  const value = useMemo<AmbientCanvasRefs>(
    () => ({
      dustCanvasRef: props.dustCanvasRef,
      inkCanvasRef: props.inkCanvasRef,
    }),
    [props.dustCanvasRef, props.inkCanvasRef]
  )

  return (
    <AmbientCanvasContext value={value}>{props.children}</AmbientCanvasContext>
  )
}

/**
 * The canvas pair rendered by the enclosing layout.
 *
 * `current` is `null` until the backdrop has committed, and stays `null` when
 * the page renders outside an ambient layout.
 *
 * The provider and its hook intentionally share this module, like every other
 * provider under `src/context`.
 */
// eslint-disable-next-line react-refresh/only-export-components
export function useAmbientCanvasRefs(): AmbientCanvasRefs {
  return useContext(AmbientCanvasContext)
}
