import { Toaster } from "@/components/motion/animated-toast-stack";
import { TooltipProvider } from "@/components/motion/tooltip";
import { CallProvider } from "@/features/call/call-provider";
import { ConfigProvider } from "@/features/config/config-provider";
import { ContextDataProvider } from "@/features/context/context-data-provider";
import { PromptProvider } from "@/features/prompt/prompt-provider";
import { Playground } from "@/features/playground/playground";

export default function App() {
  return (
    <TooltipProvider>
      <ConfigProvider>
        <ContextDataProvider>
          <PromptProvider>
            <CallProvider>
              <Playground />
            </CallProvider>
          </PromptProvider>
        </ContextDataProvider>
      </ConfigProvider>
      <Toaster position="top-center" />
    </TooltipProvider>
  );
}
