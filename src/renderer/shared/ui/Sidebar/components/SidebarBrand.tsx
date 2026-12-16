import React from 'react';

export function SidebarBrand() {
  return (
    <div className="mb-6 px-1 flex items-center gap-3">
      <div className="w-14 h-14 flex items-center justify-center shrink-0">
        <img
          src="./assets/icon.png"
          alt="Agenda FL"
          className="w-14 h-14 object-contain select-none"
          draggable={false}
        />
      </div>
      <div className="min-w-0">
        <span className="block font-sora font-bold text-base text-primary tracking-tight truncate leading-tight">
          Agenda FL
        </span>
        <span className="block font-inter text-[11px] text-outline font-medium tracking-wide truncate">
          Espaço FL
        </span>
      </div>
    </div>
  );
}
