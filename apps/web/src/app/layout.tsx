import type { Metadata } from "next";
import type { ReactNode } from "react";

import "./globals.css";
import { Oxanium, JetBrains_Mono } from "next/font/google";
import { cn } from "@/lib/utils";
import { Navbar } from "@/components/nav/navbar";

const jetbrainsMonoHeading = JetBrains_Mono({subsets:['latin'],variable:'--font-heading'});

const oxanium = Oxanium({subsets:['latin'],variable:'--font-sans'});

export const metadata: Metadata = {
  title: "AML DD",
  description: "AML and sanctions due diligence platform"
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en"
      dir="ltr"
      className={cn("font-sans", oxanium.variable, jetbrainsMonoHeading.variable)}
    >
      <body className="font-sans antialiased">
        <Navbar />
        {children}
      </body>
    </html>
  );
}
