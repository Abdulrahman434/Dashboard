/**
 * Templates: which layout the home of the screens shows, for all screens of a type or for one device group. One layout
 * is always active; Layout 1 until another is activated. The cards are shared with admin → organization → Templates
 * (LayoutCards.tsx), over the same data (services/homeLayouts.ts).
 */
import { useState } from 'react';
import { Check, X, Palette, FileText } from 'lucide-react';
import imgTemplate1 from 'figma:asset/f769ef7183e837fc09a89b05e1f616ca5c218e23.png';
import imgTemplate2 from 'figma:asset/0d17d5493f56eee9f0ea25a8f66106a8e836f6e9.png';
import type { DeviceTemplate } from '../data/deviceTemplates';
import { currentSiteId } from '../backend/sync';
import LayoutCards from './LayoutCards';

interface ThemeOption {
  id: string;
  name: string;
  thumbnail?: string;
}

const themeOptions: ThemeOption[] = [
  {
    id: 'default',
    name: 'Default',
    thumbnail: undefined // No image for default
  },
  {
    id: 'default-light',
    name: 'Default Light',
    thumbnail: imgTemplate1
  },
  {
    id: 'default-dark',
    name: 'Default Dark',
    thumbnail: imgTemplate2
  },
];

export default function TemplatesPage() {
  const [themeModalTemplate, setThemeModalTemplate] = useState<DeviceTemplate | null>(null);
  const [templateThemes, setTemplateThemes] = useState<{ [key: string]: string }>({});

  const handleApplyTheme = (templateId: string, themeId: string) => {
    setTemplateThemes(prev => ({ ...prev, [templateId]: themeId }));
    setThemeModalTemplate(null);
  };
  const getCurrentTheme = (templateId: string) => templateThemes[templateId] || 'default';

  return (
    <div className="flex-1 overflow-y-auto bg-[#fafbfc]">
      <LayoutCards site={currentSiteId()} className="p-8"
        header={tabs => (
          <div className="bg-white px-8 py-6">
            <div className="flex items-start gap-3 mb-6">
              <div className="w-10 h-10 bg-[#4EBEE3]/10 rounded-lg flex items-center justify-center shrink-0">
                <FileText size={20} className="text-[#4EBEE3]" strokeWidth={2} />
              </div>
              <div>
                <h1 className="text-[24px] font-semibold text-[#16274D] font-['Poppins',sans-serif]">Templates</h1>
                <p className="text-[14px] text-[#6B7280] font-['Poppins',sans-serif]">The home layout of your TVs and screens, for all of them or per group</p>
              </div>
            </div>
            {tabs}
          </div>
        )}
        extra={t => t.device === 'bedside' && (
          <button onClick={() => setThemeModalTemplate(t)}
            className="flex-1 h-[40px] px-4 bg-[#4ebee3] hover:bg-[#3da5ca] text-white rounded-lg flex items-center justify-center gap-2 transition-colors duration-200 font-['Poppins',sans-serif] font-medium text-[14px]">
            <Palette size={18} strokeWidth={2} />Theme/Shades
          </button>
        )} />

      {/* Theme/Shades Modal */}
      {themeModalTemplate && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          onClick={() => setThemeModalTemplate(null)}
        >
          <div
            className="bg-white rounded-2xl max-w-4xl w-full max-h-[90vh] overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h2 className="font-['Poppins',sans-serif] font-semibold text-[20px] text-[#16274D]">
                  Theme & Shades
                </h2>
                <p className="font-['Poppins',sans-serif] text-[13px] text-gray-600 mt-1">
                  Select a theme variation for {themeModalTemplate.name}
                </p>
              </div>
              <button
                onClick={() => setThemeModalTemplate(null)}
                className="p-2 hover:bg-gray-100 rounded-lg transition-colors"
              >
                <X size={20} strokeWidth={2} className="text-gray-600" />
              </button>
            </div>

            {/* Modal Content */}
            <div className="p-6 overflow-y-auto" style={{ maxHeight: 'calc(90vh - 160px)' }}>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {themeOptions.map((theme) => {
                  const isCurrentTheme = getCurrentTheme(themeModalTemplate.id) === theme.id;
                  
                  return (
                    <div
                      key={theme.id}
                      className={`bg-white rounded-xl border-2 overflow-hidden transition-all duration-200 ${
                        isCurrentTheme 
                          ? 'border-[#4ebee3] ring-2 ring-[#4ebee3]/20' 
                          : 'border-gray-200 hover:border-[#4ebee3]'
                      }`}
                    >
                      {/* Theme Preview */}
                      <div className="aspect-video bg-gray-100 overflow-hidden flex items-center justify-center relative">
                        {theme.thumbnail ? (
                          <img
                            src={theme.thumbnail}
                            alt={theme.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="flex flex-col items-center justify-center gap-3">
                            <Palette size={48} className="text-gray-300" strokeWidth={1.5} />
                            <span className="font-['Poppins',sans-serif] text-[14px] text-gray-400">
                              No Preview
                            </span>
                          </div>
                        )}
                        {isCurrentTheme && (
                          <div className="absolute top-2 right-2 bg-[#4ebee3] text-white rounded-full p-1.5">
                            <Check size={16} strokeWidth={2.5} />
                          </div>
                        )}
                      </div>

                      {/* Theme Info */}
                      <div className="p-4">
                        <h3 className="font-['Poppins',sans-serif] font-semibold text-[15px] text-[#16274D] mb-3 text-center">
                          {theme.name}
                        </h3>
                        {isCurrentTheme ? (
                          <button
                            className="w-full h-[36px] px-4 bg-green-50 text-green-600 rounded-lg flex items-center justify-center gap-2 font-['Poppins',sans-serif] font-medium text-[13px] cursor-default"
                            disabled
                          >
                            <Check size={16} strokeWidth={2} />
                            Active
                          </button>
                        ) : (
                          <button
                            onClick={() => handleApplyTheme(themeModalTemplate.id, theme.id)}
                            className="w-full h-[36px] px-4 bg-[#4ebee3] hover:bg-[#3da5ca] text-white rounded-lg flex items-center justify-center gap-2 transition-colors duration-200 font-['Poppins',sans-serif] font-medium text-[13px]"
                          >
                            <Check size={16} strokeWidth={2} />
                            Activate
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-4 border-t border-gray-200 flex justify-end">
              <button
                onClick={() => setThemeModalTemplate(null)}
                className="h-[40px] px-6 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-lg font-['Poppins',sans-serif] font-medium text-[14px] transition-colors"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}