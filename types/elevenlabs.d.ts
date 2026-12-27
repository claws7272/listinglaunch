import type { DetailedHTMLProps, HTMLAttributes } from "react";

// The ElevenLabs Conversational AI widget is a custom element loaded from
// https://unpkg.com/@elevenlabs/convai-widget-embed (see app/layout.tsx).
declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "elevenlabs-convai": DetailedHTMLProps<HTMLAttributes<HTMLElement>, HTMLElement> & {
        "agent-id": string;
        variant?: string;
        placement?: string;
        [attr: `${string}-${string}`]: string | undefined;
      };
    }
  }
}
