"use client";

import React, { useState, useEffect } from "react";
import Image from "next/image";
import { useApi } from "@/lib/api-client";

/**
 * DataflowPanel Component
 * 
 * Visual map showing data flow connections between services.
 * - All boxes same size
 * - LM Studio and LB danton horizontal on same line
 * - n8n vertical above LB danton
 * - Always show lines where dataflow exists (LM Studio → LB danton, n8n → LB danton)
 */
export function DataflowPanel() {
  const [lmStudioActive, setLmStudioActive] = useState(false);
  const [n8nActive, setN8nActive] = useState(false);
  const { get } = useApi();

  // Check LM Studio status - update every 5 minutes
  useEffect(() => {
    const checkLMStudio = async () => {
      try {
        // Check localStorage first
        const stored = localStorage.getItem("lm_studio_active");
        if (stored === "true") {
          setLmStudioActive(true);
          return;
        }

        // Check API status
        const health = await get("/api/llm/health").catch(() => null);
        if (health?.available) {
          setLmStudioActive(true);
          localStorage.setItem("lm_studio_active", "true");
        } else {
          setLmStudioActive(false);
        }
      } catch {
        setLmStudioActive(false);
      }
    };

    checkLMStudio();
    const interval = setInterval(checkLMStudio, 600000); // Check every 10 minutes (reduced to minimize backend load)
    return () => clearInterval(interval);
  }, [get]);

  // Check n8n status - update every 5 minutes
  useEffect(() => {
    const checkN8n = async () => {
      try {
        const workflows = await get("/api/workflows").catch(() => null);
        if (workflows?.n8n_status?.running) {
          setN8nActive(true);
        } else {
          setN8nActive(false);
        }
      } catch {
        setN8nActive(false);
      }
    };

    checkN8n();
    const interval = setInterval(checkN8n, 600000); // Check every 10 minutes (reduced to minimize backend load)
    return () => clearInterval(interval);
  }, [get]);

  // Calculate height based on active services
  const containerHeight = n8nActive ? "h-48" : "h-32";

  return (
    <div className="bg-blue-50/80 backdrop-blur-xl rounded-xl p-4 border border-blue-200/50 text-slate-800">
      <div className="flex items-center justify-between mb-3">
        <h3 className="text-sm font-semibold text-slate-800 uppercase tracking-wide">
          Dataflow
        </h3>
      </div>

      {/* Visual Dataflow Map */}
      <div className={`relative w-full ${containerHeight} flex items-center justify-center`}>
        {/* Horizontal Line: LM Studio → LB danton 
            Connects right edge center of LM Studio (80px from left) to left edge center of LB danton (80px from right) */}
        {lmStudioActive && (
          <div className="absolute top-1/2 left-20 right-20 -translate-y-1/2 z-0 h-1">
            {/* Base Line - thicker and darker */}
            <div className="absolute inset-0 bg-slate-500/60"></div>
            {/* Animated Light Flow */}
            <div className="absolute inset-0 overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-r from-transparent via-blue-600/90 to-transparent animate-flow-light"></div>
            </div>
          </div>
        )}

        {/* Vertical Line: n8n → LB danton
            Connects bottom edge of n8n box to top edge of LB danton box
            n8n bottom: 50% - 80px (mt-20) + 32px (half box) = 50% - 48px
            LB danton top: 50% - 32px (half box)
            Line: from 50% - 48px to 50% - 32px, height = 16px (just the gap) */}
        {n8nActive && (
          <div className="absolute right-12 w-1 z-0" style={{ top: 'calc(50% - 48px)', height: '16px' }}>
            {/* Base Line - darker */}
            <div className="absolute inset-0 bg-slate-500/60"></div>
            {/* Animated Light Flow - from bottom to top */}
            <div className="absolute inset-0 overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-t from-transparent via-blue-600/90 to-transparent animate-flow-light-vertical-reverse"></div>
            </div>
          </div>
        )}

        {/* Left Side: LM Studio (horizontal line with LB danton) */}
        {lmStudioActive && (
          <div className="absolute left-4 top-1/2 -translate-y-1/2 flex flex-col items-center z-10">
            <div className="relative w-16 h-16 bg-blue-900/80 rounded-lg p-2 border border-blue-700/50 backdrop-blur-sm shadow-lg/20">
              <div className="relative w-full h-full">
                <Image
                  src="/images/lmstudio.png"
                  alt="LM Studio"
                  fill
                  className="object-contain scale-75"
                />
              </div>
            </div>
          </div>
        )}

        {/* Right Side: n8n (vertical, on top) + LB danton (horizontal, same height as LM Studio) */}
        {/* n8n Logo (vertical, on top) - only show if active */}
        {n8nActive && (
          <div className="absolute right-4 top-1/2 -translate-y-1/2 -mt-20 flex flex-col items-center z-10">
            <div className="relative w-16 h-16 bg-blue-900/80 rounded-lg p-2 border border-blue-700/50 backdrop-blur-sm shadow-lg/20">
              <Image
                src="/images/n8n-color.png"
                alt="n8n"
                fill
                className="object-contain scale-75"
              />
            </div>
          </div>
        )}

        {/* LB danton Logo (horizontal line with LM Studio, always shown - same height as LM Studio) */}
        <div className="absolute right-4 top-1/2 -translate-y-1/2 flex flex-col items-center z-10">
          <div className="relative w-16 h-16 bg-blue-900/80 rounded-lg p-2 border border-blue-700/50 backdrop-blur-sm shadow-lg/20">
            <Image
              src="/images/LogoWhite.png"
              alt="LB danton"
              fill
              className="object-contain"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

