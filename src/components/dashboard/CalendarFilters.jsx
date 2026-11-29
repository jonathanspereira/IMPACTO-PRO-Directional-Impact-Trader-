import React from 'react';
import { Filter, Star } from 'lucide-react';
import { Select } from '@/components/ui/input';
import { Button } from '@/components/ui/button';

export default function CalendarFilters({
  impactFilter,
  onImpactChange,
  countryFilter,
  onCountryChange,
  onlyFavorites,
  onToggleFavorites,
  countries = [],
}) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex items-center gap-1.5 text-xs text-slate-400">
        <Filter className="h-3.5 w-3.5 text-violet-400" />
        <span>Filtros:</span>
      </div>

      <Select
        value={impactFilter}
        onChange={(e) => onImpactChange(e.target.value)}
        className="h-8 w-36 text-xs"
        aria-label="Filtrar por impacto"
      >
        <option value="all">Todos impactos</option>
        <option value="high">Alto impacto (3★)</option>
        <option value="medium">Médio impacto (2★)</option>
        <option value="low">Baixo impacto (1★)</option>
      </Select>

      <Select
        value={countryFilter}
        onChange={(e) => onCountryChange(e.target.value)}
        className="h-8 w-32 text-xs"
        aria-label="Filtrar por país ou moeda"
      >
        <option value="all">Todas moedas</option>
        {countries.map((c) => (
          <option key={c} value={c}>
            {c}
          </option>
        ))}
      </Select>

      <Button
        size="sm"
        variant={onlyFavorites ? 'default' : 'outline'}
        onClick={onToggleFavorites}
        className="h-8 text-xs"
      >
        <Star className={onlyFavorites ? 'h-3.5 w-3.5 fill-current' : 'h-3.5 w-3.5'} />
        Favoritos
      </Button>
    </div>
  );
}
