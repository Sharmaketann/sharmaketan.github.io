"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useCallback, useState } from "react";

const Lanyard3D = dynamic(() => import("./lanyard-3d"), {
  ssr: false,
  loading: () => <div className="w-full h-full" aria-hidden />,
});

export function LanyardPass() {
  const [unavailable, setUnavailable] = useState(false);
  const showFallback = useCallback(() => setUnavailable(true), []);
  return (
    <div className="relative h-[390px] w-full md:h-auto md:min-h-[clamp(520px,calc(100svh-130px),740px)] md:self-stretch">
      <div className="absolute inset-x-0 bottom-9 top-0 z-10">
        {unavailable ? (
          <div aria-hidden="true" className="flex h-full items-center justify-center">
            <div className="w-52 rotate-3 rounded-2xl border border-[#c08a3e]/40 bg-[#f7f1e7] p-5 text-center text-[#18130c] shadow-xl">
              <Image src="/_static/me1.jpg" alt="" width={116} height={116} className="mx-auto h-28 w-28 rounded-full object-cover" />
              <p className="mt-4 font-semibold">Sharma Ketan</p>
              <p className="mt-1 text-xs">Senior Backend Developer</p>
            </div>
          </div>
        ) : <Lanyard3D onUnavailable={showFallback} />}
      </div>
      <p className="absolute inset-x-0 bottom-4 text-center text-xs text-slate-600 dark:text-slate-300">
        {unavailable ? "Static trading pass" : <><span className="motion-reduce:hidden">Drag the pass · </span>Tap to flip</>}
      </p>
    </div>
  );
}
