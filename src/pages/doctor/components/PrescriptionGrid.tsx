import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { Plus, Trash2, Eye, X, ClipboardCheck, ShieldAlert, Search, Database } from 'lucide-react';
import type { HerbLibrary, HerbLibraryItem } from '../../../types';
import { herbLibraryService } from '../../../services/herbLibraryService';
import { getLibraryColorClasses } from '../../admin/AdminInventory';

export interface HerbRow { id: string; name: string; form: string; libraryId: string; dosage: string; unit: string; concentration: string; stock: string; instruction: string; safeLimit: string; category?: string; isDosageUnconfirmed?: boolean; }
export interface Formula { id: string; name: string; days: number; dosesPerDay: number; herbs: HerbRow[]; }

const UNITS = ['克', '錢', '粒'];
const INSTRUCTIONS = ['先煎', '後下', '沖服', '烊化', '包煎', '常規'];

interface PrescriptionGridProps {
    formulas: Formula[];
    onChange: (formulas: Formula[]) => void;
    advice: string;
    onAdviceChange: (val: string) => void;
    contraindications: string;
    onContraindicationsChange: (val: string) => void;
    incomingHerb: string;
    onHerbAdded: () => void;
    onTotalDaysChange: (totalDays: number) => void;
    highlight?: boolean;
    clinicId?: string;
    readOnly?: boolean;
    onPreviewPrescription?: () => void;
}

const PrescriptionGrid: React.FC<PrescriptionGridProps> = ({
    formulas,
    onChange,
    advice,
    onAdviceChange,
    contraindications,
    onContraindicationsChange,
    incomingHerb,
    onHerbAdded,
    onTotalDaysChange,
    highlight,
    clinicId = '',
    readOnly = false,
    onPreviewPrescription,
}) => {
    const [activeFormulaId, setActiveFormulaId] = useState('');
    const [editingFormulaId, setEditingFormulaId] = useState<string | null>(null);
    const [editingFormulaName, setEditingFormulaName] = useState('');

    // ── Herb Library state ─────────────────────────────────────────────────────
    const [herbLibraries, setHerbLibraries] = useState<HerbLibrary[]>([]);
    const [selectedLibraryId, setSelectedLibraryId] = useState<string>('');
    const [libraryItems, setLibraryItems] = useState<HerbLibraryItem[]>([]);
    const [herbSearch, setHerbSearch] = useState('');
    const [showSearchResults, setShowSearchResults] = useState(false);
    const searchResultsRef = useRef<HTMLDivElement>(null);

    const fetchLibraries = useCallback(async () => {
        try {
            const libs = await herbLibraryService.getLibraries(clinicId);
            setHerbLibraries(libs);
            if (libs.length > 0 && !selectedLibraryId) {
                const defaultLib = libs.find(l => l.isDefault) || libs[0];
                setSelectedLibraryId(defaultLib.id);
            }
        } catch (err) {
            console.error('Failed to load herb libraries:', err);
        }
    }, [clinicId]);

    useEffect(() => { fetchLibraries(); }, [fetchLibraries]);

    useEffect(() => {
        if (!selectedLibraryId) { setLibraryItems([]); return; }
        herbLibraryService.getItems(selectedLibraryId).then(setLibraryItems).catch(() => setLibraryItems([]));
    }, [selectedLibraryId]);

    const searchResults = useMemo(() => {
        if (!herbSearch.trim() || libraryItems.length === 0) return [];
        const q = herbSearch.trim().toLowerCase();
        return libraryItems.filter(it => {
            const name = (it.name || '').toLowerCase();
            const itemId = (it.itemId || '').toLowerCase();
            return name.includes(q) || itemId.includes(q);
        }).slice(0, 20);
    }, [herbSearch, libraryItems]);

    useEffect(() => {
        setShowSearchResults(herbSearch.trim().length > 0 && searchResults.length > 0);
    }, [herbSearch, searchResults]);

    useEffect(() => {
        const handler = (e: MouseEvent) => {
            if (searchResultsRef.current && !searchResultsRef.current.contains(e.target as Node)) {
                setShowSearchResults(false);
            }
        };
        document.addEventListener('mousedown', handler);
        return () => document.removeEventListener('mousedown', handler);
    }, []);

    const selectedLibraryName = useMemo(() => {
        const lib = herbLibraries.find(l => l.id === selectedLibraryId);
        return lib?.name || '';
    }, [herbLibraries, selectedLibraryId]);

    const selectedLibraryCategory = useMemo(() => {
        const lib = herbLibraries.find(l => l.id === selectedLibraryId);
        return lib?.category || '';
    }, [herbLibraries, selectedLibraryId]);

    const defaultLibrary = useMemo(() => herbLibraries.find(l => l.isDefault) || herbLibraries[0], [herbLibraries]);
    const defaultLibraryName = defaultLibrary?.name || '';
    const defaultLibraryId = defaultLibrary?.id || '';

    const handleSelectHerbFromLibrary = (item: HerbLibraryItem) => {
        const libName = selectedLibraryName || defaultLibraryName;
        const libCategory = selectedLibraryCategory || '';
        const newFormulas = formulas.map(f => {
            if (f.id === activeFormulaId) {
                const lastHerb = f.herbs[f.herbs.length - 1];
                let newHerbs = [...f.herbs];
                if (lastHerb && lastHerb.name === '' && lastHerb.dosage === '') {
                    newHerbs[newHerbs.length - 1] = { ...lastHerb, name: item.name, form: libName, libraryId: selectedLibraryId, concentration: item.concentration || '5:1', category: libCategory };
                } else {
                    newHerbs.push({ id: Date.now().toString(), name: item.name, form: libName, libraryId: selectedLibraryId, dosage: '', unit: '克', concentration: item.concentration || '5:1', stock: '-', instruction: '常規', safeLimit: '無', category: libCategory });
                }
                return { ...f, herbs: newHerbs };
            }
            return f;
        });
        onChange(newFormulas);
        setHerbSearch('');
        setShowSearchResults(false);
    };

    // Store callback in ref to avoid triggering re-renders
    const onTotalDaysChangeRef = useRef(onTotalDaysChange);
    onTotalDaysChangeRef.current = onTotalDaysChange;
    const onChangeRef = useRef(onChange);
    onChangeRef.current = onChange;
    const onHerbAddedRef = useRef(onHerbAdded);
    onHerbAddedRef.current = onHerbAdded;

    const totalDays = useMemo(() => formulas.reduce((sum, f) => sum + f.days, 0), [formulas]);

    useEffect(() => {
        onTotalDaysChangeRef.current(totalDays);
    }, [totalDays]);

    useEffect(() => {
        if (formulas.length > 0) {
            const exists = formulas.some(f => f.id === activeFormulaId);
            if (!activeFormulaId || !exists) {
                setActiveFormulaId(formulas[0].id);
            }
        }
    }, [formulas, activeFormulaId]);

    useEffect(() => {
        if (incomingHerb) {
            const newFormulas = formulas.map(f => {
                if (f.id === activeFormulaId) {
                    const lastHerb = f.herbs[f.herbs.length - 1];
                    let newHerbs = [...f.herbs];
                    if (lastHerb && lastHerb.name === '' && lastHerb.dosage === '') {
                        newHerbs[newHerbs.length - 1] = { ...lastHerb, name: incomingHerb };
                    } else {
                        newHerbs.push({ id: Date.now().toString(), name: incomingHerb, form: defaultLibraryName, libraryId: defaultLibraryId, dosage: '', unit: '克', concentration: '5:1', stock: '-', instruction: '常規', safeLimit: '無' });
                    }
                    return { ...f, herbs: newHerbs };
                }
                return f;
            });
            onChangeRef.current(newFormulas);
            onHerbAddedRef.current();
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [incomingHerb, activeFormulaId]);

    const activeFormula = formulas.find(f => f.id === activeFormulaId) || formulas[0];

    const formColorMap = useMemo(() => {
        const map = new Map<string, ReturnType<typeof getLibraryColorClasses>>();
        for (const lib of herbLibraries) {
            map.set(lib.name, getLibraryColorClasses(lib.color));
        }
        return map;
    }, [herbLibraries]);

    const getFormColor = (form: string) => formColorMap.get(form || '') || { border: 'border-l-gray-300', bg: 'bg-gray-50', text: 'text-gray-600' };

    const addFormula = () => {
        const newId = Date.now().toString();
        onChange([...formulas, { id: newId, name: `處方 ${formulas.length + 1}`, days: 3, dosesPerDay: 2, herbs: [{ id: Date.now().toString(), name: '', form: defaultLibraryName, libraryId: defaultLibraryId, dosage: '', unit: '克', concentration: '5:1', stock: '-', instruction: '常規', safeLimit: '無' }] }]);
        setActiveFormulaId(newId);
    };

    const removeFormula = (e: React.MouseEvent, formulaId: string) => {
        e.stopPropagation();
        if (formulas.length === 1) return;
        const newFormulas = formulas.filter(f => f.id !== formulaId);
        onChange(newFormulas);
        if (activeFormulaId === formulaId) setActiveFormulaId(newFormulas[0].id);
    };

    const updateHerb = (herbId: string, field: keyof HerbRow, value: string) => {
        const newFormulas = formulas.map(f => f.id === activeFormulaId ? { ...f, herbs: f.herbs.map(h => h.id === herbId ? { ...h, [field]: value } : h) } : f);
        onChange(newFormulas);
    };

    const updateFormulaMeta = (field: 'days' | 'dosesPerDay', value: number) => {
        const newFormulas = formulas.map(f => f.id === activeFormulaId ? { ...f, [field]: value } : f);
        onChange(newFormulas);
    };

    const saveFormulaName = useCallback(() => {
        if (!editingFormulaId) return;
        const newFormulas = formulas.map(f =>
            f.id === editingFormulaId
                ? { ...f, name: editingFormulaName.trim() || '未命名處方' }
                : f
        );
        onChange(newFormulas);
        setEditingFormulaId(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [editingFormulaId, editingFormulaName, formulas]);

    const removeHerb = (herbId: string) => {
        const newFormulas = formulas.map(f => {
            if (f.id === activeFormulaId) {
                const newHerbs = f.herbs.filter(h => h.id !== herbId);
                if (newHerbs.length === 0) newHerbs.push({ id: Date.now().toString(), name: '', form: defaultLibraryName, libraryId: defaultLibraryId, dosage: '', unit: '克', concentration: '5:1', stock: '-', instruction: '常規', safeLimit: '無' });
                return { ...f, herbs: newHerbs };
            }
            return f;
        });
        onChange(newFormulas);
    };

    const addEmptyRow = () => {
        const newFormulas = formulas.map(f => f.id === activeFormulaId ? { ...f, herbs: [...f.herbs, { id: Date.now().toString(), name: '', form: defaultLibraryName, libraryId: defaultLibraryId, dosage: '', unit: '克', concentration: '5:1', stock: '-', instruction: '常規', safeLimit: '無' }] } : f);
        onChange(newFormulas);
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, index: number, field: 'name' | 'dosage') => {
        if (e.key === 'Enter' || e.key === 'ArrowDown') {
            e.preventDefault();
            const isLastRow = index === activeFormula.herbs.length - 1;
            if (isLastRow && e.key === 'Enter') {
                addEmptyRow();
                setTimeout(() => {
                    document.getElementById(`herb-${field}-${activeFormula.id}-${index + 1}`)?.focus();
                }, 50);
            } else if (!isLastRow) {
                document.getElementById(`herb-${field}-${activeFormula.id}-${index + 1}`)?.focus();
            }
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (index > 0) {
                document.getElementById(`herb-${field}-${activeFormula.id}-${index - 1}`)?.focus();
            }
        } else if (e.key === 'ArrowRight') {
            const target = e.target as HTMLInputElement;
            if (target.selectionStart === target.value.length) {
                e.preventDefault();
                if (field === 'name') {
                    document.getElementById(`herb-dosage-${activeFormula.id}-${index}`)?.focus();
                } else if (field === 'dosage' && index < activeFormula.herbs.length - 1) {
                    document.getElementById(`herb-name-${activeFormula.id}-${index + 1}`)?.focus();
                }
            }
        } else if (e.key === 'ArrowLeft') {
            const target = e.target as HTMLInputElement;
            if (target.selectionStart === 0) {
                e.preventDefault();
                if (field === 'dosage') {
                    document.getElementById(`herb-name-${activeFormula.id}-${index}`)?.focus();
                } else if (field === 'name' && index > 0) {
                    document.getElementById(`herb-dosage-${activeFormula.id}-${index - 1}`)?.focus();
                }
            }
        }
    };

    return (
        <div className={`flex flex-col h-full relative transition-all duration-500 rounded-sm ${highlight ? 'bg-theme-primary/5 ring-1 ring-theme-primary/20 scale-[0.995]' : ''}`}>
            {/* Header & Meta Consolidated */}
            <div className="flex items-center justify-between bg-theme-bg/50 p-2 border-b border-theme-border rounded-t-sm gap-4 shrink-0 flex-wrap md:flex-nowrap">
                {/* Left Side: Formula Tabs */}
                <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar">
                    {formulas.map(f => (
                        <div key={f.id} className="relative group flex items-center">
                            {editingFormulaId === f.id ? (
                                <input
                                    value={editingFormulaName}
                                    onChange={(e) => setEditingFormulaName(e.target.value)}
                                    onBlur={() => saveFormulaName()}
                                    onKeyDown={(e) => { if (e.key === 'Enter') saveFormulaName(); }}
                                    autoFocus
                                    className="w-24 px-2 py-0.5 text-xs font-bold text-theme-primary bg-theme-surface border border-theme-primary rounded outline-none pr-7"
                                />
                            ) : (
                                <button
                                    onClick={() => setActiveFormulaId(f.id)}
                                    onDoubleClick={() => { setEditingFormulaId(f.id); setEditingFormulaName(f.name); }}
                                    className={`px-3 py-1 rounded text-xs font-bold transition-all pr-7 whitespace-nowrap ${activeFormulaId === f.id ? 'bg-theme-primary text-white shadow-sm ring-1 ring-theme-primary/20' : 'bg-theme-surface text-theme-text-muted border border-theme-border hover:text-theme-primary'}`}
                                >
                                    {f.name}
                                </button>
                            )}
                            {formulas.length > 1 && (
                                <button onClick={(e) => removeFormula(e, f.id)} className={`absolute right-1 p-0.5 rounded-full transition-colors ${activeFormulaId === f.id ? 'text-white/70 hover:text-white hover:bg-white/20' : 'text-theme-text-muted hover:text-red-500 hover:bg-red-50'}`}>
                                    <X size={12} />
                                </button>
                            )}
                        </div>
                    ))}
                    <button onClick={addFormula} disabled={readOnly} className="px-2 py-1 rounded text-xs text-theme-text-muted border border-dashed border-theme-border hover:text-theme-primary hover:border-theme-primary flex items-center gap-1 transition-colors shrink-0 disabled:opacity-40 disabled:pointer-events-none">
                        <Plus size={12} /> 新增方劑
                    </button>
                </div>

                {/* Center: Herb Library Toolbar */}
                <div className="flex items-center gap-2 shrink-0 relative" ref={searchResultsRef}>
                    <div className="flex items-center gap-1">
                        <Database size={12} className="text-theme-text-muted" />
                        <select
                            value={selectedLibraryId}
                            onChange={e => setSelectedLibraryId(e.target.value)}
                            className="bg-theme-bg border border-theme-border rounded px-1.5 py-0.5 text-xs text-theme-text font-bold focus:border-theme-primary outline-none cursor-pointer max-w-[120px]"
                        >
                            <option value="">選擇藥庫</option>
                            {herbLibraries.map(lib => (
                                <option key={lib.id} value={lib.id}>{lib.name}</option>
                            ))}
                        </select>
                    </div>
                    <div className="relative">
                        <Search size={12} className="absolute left-1.5 top-1/2 -translate-y-1/2 text-theme-text-muted pointer-events-none" />
                        <input
                            type="text"
                            value={herbSearch}
                            onChange={e => setHerbSearch(e.target.value)}
                            onFocus={() => { if (searchResults.length > 0) setShowSearchResults(true); }}
                            placeholder="搜尋藥品..."
                            disabled={!selectedLibraryId || readOnly}
                            className="w-28 pl-6 pr-2 py-0.5 bg-theme-bg border border-theme-border rounded text-xs text-theme-text font-bold focus:border-theme-primary outline-none disabled:opacity-40"
                        />
                        {showSearchResults && (
                            <div className="absolute top-full left-0 mt-1 w-64 bg-theme-surface border border-theme-border rounded-sm shadow-lg z-50 max-h-60 overflow-y-auto custom-scrollbar">
                                {searchResults.map(item => (
                                    <button
                                        key={item.id}
                                        onClick={() => handleSelectHerbFromLibrary(item)}
                                        className="w-full text-left px-3 py-2 hover:bg-theme-bg transition-colors border-b border-theme-border last:border-0 flex items-center justify-between gap-2"
                                    >
                                        <div className="min-w-0">
                                            <span className="text-xs font-bold text-theme-text block truncate">{item.name}</span>
                                            <span className="text-[10px] text-theme-text-muted">編號: {item.itemId} · 濃度: {item.concentration}</span>
                                        </div>
                                        <Plus size={12} className="text-theme-primary shrink-0" />
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Side: Meta Inputs & Actions */}
                <div className="flex items-center gap-4 ml-auto shrink-0">
                    <div className="flex items-center gap-1.5">
                        <label className="text-[11px] font-bold text-theme-text-muted whitespace-nowrap">日數:</label>
                        <input type="number" min="1" value={activeFormula.days} onChange={(e) => updateFormulaMeta('days', parseInt(e.target.value) || 1)} disabled={readOnly} className="w-12 px-1.5 py-0.5 bg-theme-bg border border-theme-border rounded text-xs text-theme-text font-bold text-center focus:border-theme-primary outline-none disabled:opacity-70" />
                    </div>
                    <div className="flex items-center gap-1.5">
                        <label className="text-[11px] font-bold text-theme-text-muted whitespace-nowrap">次/日:</label>
                        <input type="number" min="1" value={activeFormula.dosesPerDay} onChange={(e) => updateFormulaMeta('dosesPerDay', parseInt(e.target.value) || 1)} disabled={readOnly} className="w-12 px-1.5 py-0.5 bg-theme-bg border border-theme-border rounded text-xs text-theme-text font-bold text-center focus:border-theme-primary outline-none disabled:opacity-70" />
                    </div>
                    <div className="text-[11px] font-bold text-theme-primary bg-theme-primary/10 px-2 py-0.5 rounded border border-theme-primary/20 whitespace-nowrap">
                        共 {activeFormula.days * activeFormula.dosesPerDay} 包
                    </div>
                    <button onClick={() => onPreviewPrescription?.()} className="px-2.5 py-1 bg-theme-primary text-white font-bold border border-theme-primary/20 rounded text-xs flex items-center gap-1 hover:bg-theme-primary/90 shadow-sm transition-all shrink-0">
                        <Eye size={12} /> 預覽處方
                    </button>
                </div>
            </div>

            {/* Grid Body (2-Column Layout with single line herb entry) */}
            <div className="flex-1 overflow-y-auto p-3 grid grid-cols-2 gap-x-6 gap-y-3 custom-scrollbar bg-theme-surface items-start content-start">
                {activeFormula.herbs.map((herb, index) => {
                    const fc = getFormColor(herb.form);
                    return (
                    <div key={herb.id} className={`flex items-center justify-between hover:bg-theme-bg p-1.5 rounded border border-theme-border border-l-4 ${fc.border} hover:border-theme-primary/50 shadow-xs bg-white gap-1.5`} title={`倍數: ${herb.concentration} | 存量: ${herb.stock} | 警告: ${herb.safeLimit} | 藥廠: ${herb.form}`}>
                        <div className="flex items-center gap-1.5 flex-1 min-w-0">
                            <input
                                id={`herb-name-${activeFormula.id}-${index}`}
                                type="text"
                                className="w-24 shrink-0 bg-theme-surface border border-theme-border rounded px-2 py-1 text-xs text-theme-text font-bold focus:border-theme-primary outline-none disabled:opacity-70"
                                value={herb.name}
                                onChange={(e) => updateHerb(herb.id, 'name', e.target.value)}
                                onKeyDown={(e) => handleKeyDown(e, index, 'name')}
                                autoComplete="off"
                                placeholder="藥名..."
                                disabled={readOnly}
                            />
                            <select
                                className={`w-[70px] shrink-0 ${fc.bg} border border-theme-border rounded px-1 py-1 text-xs ${fc.text} font-bold text-center outline-none cursor-pointer appearance-none disabled:opacity-70`}
                                title={herb.form}
                                value={herb.libraryId}
                                onChange={(e) => {
                                    if (readOnly) return;
                                    const lib = herbLibraries.find(l => l.id === e.target.value);
                                    const newFormulas = formulas.map(f => f.id === activeFormulaId ? { ...f, herbs: f.herbs.map(h => h.id === herb.id ? { ...h, libraryId: e.target.value, form: lib?.name || '', category: lib?.category || '', isDosageUnconfirmed: true } : h) } : f);
                                    onChange(newFormulas);
                                }}
                                disabled={readOnly}
                            >
                                <option value="">—</option>
                                {herbLibraries.map(lib => (
                                    <option key={lib.id} value={lib.id}>{lib.name}</option>
                                ))}
                            </select>
                            <input
                                id={`herb-dosage-${activeFormula.id}-${index}`}
                                type="number"
                                className={`w-[50px] shrink-0 bg-theme-surface border border-theme-border rounded px-2 py-1 text-xs focus:border-theme-primary text-right outline-none disabled:opacity-70 ${herb.isDosageUnconfirmed ? 'text-theme-text-muted font-normal' : 'text-theme-text font-bold'}`}
                                value={herb.dosage}
                                onChange={(e) => {
                                    if (readOnly) return;
                                    const newFormulas = formulas.map(f => f.id === activeFormulaId ? { ...f, herbs: f.herbs.map(h => h.id === herb.id ? { ...h, dosage: e.target.value, isDosageUnconfirmed: false } : h) } : f);
                                    onChange(newFormulas);
                                }}
                                onKeyDown={(e) => handleKeyDown(e, index, 'dosage')}
                                placeholder="用量"
                                disabled={readOnly}
                            />
                            <select tabIndex={-1} className="w-[45px] shrink-0 bg-theme-surface border border-theme-border rounded px-1 py-1 text-xs text-theme-text focus:border-theme-primary outline-none disabled:opacity-70" value={herb.unit} onChange={(e) => updateHerb(herb.id, 'unit', e.target.value)} disabled={readOnly}>
                                {UNITS.map(u => <option key={u} value={u}>{u}</option>)}
                            </select>
                            <select tabIndex={-1} className="w-[65px] shrink-0 bg-theme-surface border border-theme-border rounded px-1 py-1 text-xs text-theme-text focus:border-theme-primary outline-none disabled:opacity-70" value={herb.instruction} onChange={(e) => updateHerb(herb.id, 'instruction', e.target.value)} disabled={readOnly}>
                                {INSTRUCTIONS.map(i => <option key={i} value={i}>{i}</option>)}
                            </select>
                            {herb.safeLimit !== '無' && (
                                <span className="text-red-500 font-bold text-[10px] shrink-0" title={`警告: ${herb.safeLimit}`}>⚠️</span>
                            )}
                        </div>
                        <button tabIndex={-1} onClick={() => removeHerb(herb.id)} disabled={readOnly} className="w-[20px] h-[20px] shrink-0 text-theme-text-muted hover:text-red-500 hover:bg-red-50 rounded-full flex justify-center items-center transition-colors disabled:opacity-30 disabled:pointer-events-none">
                            <Trash2 size={12} />
                        </button>
                    </div>
                    );
                })}
            </div>

            {/* Advice area */}
            <div className="shrink-0 p-3 bg-theme-bg/30 border-t border-theme-border space-y-3">
                <div className="flex gap-4">
                    <div className="flex-1 space-y-1.5">
                        <label className="text-[11px] font-bold text-theme-primary flex items-center gap-1.5">
                            <ClipboardCheck size={12} /> 醫囑
                        </label>
                        <textarea value={advice} onChange={(e) => onAdviceChange(e.target.value)} className="w-full h-16 bg-theme-surface border border-theme-border rounded-sm p-2 text-xs text-theme-text outline-none resize-none disabled:opacity-70" placeholder="醫囑..." disabled={readOnly} />
                    </div>
                    <div className="flex-1 space-y-1.5">
                        <label className="text-[11px] font-bold text-stone-600 flex items-center gap-1.5">
                            <ShieldAlert size={12} /> 禁忌
                        </label>
                        <textarea value={contraindications} onChange={(e) => onContraindicationsChange(e.target.value)} className="w-full h-16 bg-theme-surface border border-theme-border rounded-sm p-2 text-xs text-theme-text outline-none resize-none disabled:opacity-70" placeholder="禁忌..." disabled={readOnly} />
                    </div>
                </div>
            </div>

        </div>
    );
};

export default PrescriptionGrid;