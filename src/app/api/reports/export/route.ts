import { apiRoute } from "@/server/http";
import { noteTemplate } from "@/lib/inputs";
import { z } from "zod";
import { currentUser } from "@/server/session";
import {
  dashboardComparison,
  daysIn,
  rangeSchema,
} from "@/server/reports/period";
import { loadReport } from "@/server/reports";
import { csv, workbook } from "@/server/reports/export";
export const GET = apiRoute(
  "reports.export",
  async (req: Request) => {
    const actor = await currentUser();
    if (actor?.role !== "OWNER")
      return new Response(null, { status: actor ? 403 : 401 });
    const q = rangeSchema
      .safeExtend({
        template: noteTemplate.optional(),
        format: z.enum(["csv", "xlsx"]),
        period: z.literal("week").optional(),
      })
      .strict()
      .safeParse(Object.fromEntries(new URL(req.url).searchParams));
    if (!q.success) return new Response(null, { status: 400 });
    const { format, period, template, ...range } = q.data;
    if (period && (daysIn(range) > 7 || new Date(range.from).getUTCDay() !== 6))
      return new Response(null, { status: 400 });
    const r = await loadReport(
      range,
      dashboardComparison(range, period === "week"),
      template,
    );
    const excel = format === "xlsx";
    return new Response(excel ? new Uint8Array(await workbook(r)) : csv(r), {
      headers: {
        "Content-Type": excel
          ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          : "text/csv; charset=utf-8",
        "Content-Disposition":
          'attachment; filename="report-' +
          range.from +
          "-" +
          range.to +
          "." +
          format +
          '"',
        "Cache-Control": "private, no-store",
      },
    });
  },
  true,
);
