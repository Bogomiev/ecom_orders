import { WidgetPanel } from "@/shared/ui/widget-panel";
import { SalesWidget } from "./sales-widget";

export function KeyIndicators() {
  return (
    <WidgetPanel
      accent="cyan"
      description="Показатели магазина"
      icon="chart"
      title="Дашборд"
    >
      <SalesWidget />
    </WidgetPanel>
  );
}
