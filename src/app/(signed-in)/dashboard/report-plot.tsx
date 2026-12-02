"use client";

import dynamic from "next/dynamic";

export const ReportPlot = dynamic(() => import("./report-bars"), {
  ssr: false,
});
