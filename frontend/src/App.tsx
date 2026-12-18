import { Toaster } from "@/components/motion/animated-toast-stack";
import { TooltipProvider } from "@/components/motion/tooltip";
import { CallProvider } from "@/features/call/call-provider";
import { ConfigProvider } from "@/features/config/config-provider";
import { Playground } from "@/features/playground/playground";

export default function App() {
  return (
    <TooltipProvider>
      <ConfigProvider>
        <CallProvider>
          <Playground />
        </CallProvider>
      </ConfigProvider>
      <Toaster position="top-center" />
    </TooltipProvider>
  );
}
