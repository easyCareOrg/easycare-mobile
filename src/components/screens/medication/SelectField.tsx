import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { ChevronDown } from 'lucide-react-native';

export type SelectOption = { value: string; label: string; description?: string };

interface SelectFieldProps {
  label: string;
  options: SelectOption[];
  value: string | null;
  onChange: (value: string) => void;
  placeholder?: string;
  emptyMessage?: string;
}

/** Desplegable en línea, como el de frecuencia del formulario de rutinas. */
export function SelectField({
  label,
  options,
  value,
  onChange,
  placeholder = 'Selecciona una opción',
  emptyMessage = 'No hay opciones disponibles.',
}: SelectFieldProps) {
  const [isOpen, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);

  return (
    <View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${selected?.label ?? placeholder}`}
        accessibilityState={{ expanded: isOpen }}
        className="min-h-12 flex-row items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3"
        onPress={() => setOpen((open) => !open)}
      >
        <Text
          className={`flex-1 text-base ${selected ? 'text-slate-900' : 'text-slate-400'}`}
          numberOfLines={1}
        >
          {selected?.label ?? placeholder}
        </Text>
        <ChevronDown color="#0f172a" size={16} />
      </Pressable>

      {isOpen ? (
        <View className="mt-2 overflow-hidden rounded-xl border border-slate-200">
          {options.length === 0 ? (
            <Text className="bg-white px-3 py-3 text-base text-slate-500">{emptyMessage}</Text>
          ) : (
            options.map((option) => (
              <Pressable
                key={option.value}
                accessibilityRole="button"
                accessibilityState={{ selected: option.value === value }}
                className={`min-h-12 justify-center px-3 py-2 active:bg-slate-100 ${
                  option.value === value ? 'bg-teal-50' : 'bg-white'
                }`}
                onPress={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
              >
                <Text className="text-base text-slate-900">{option.label}</Text>
                {option.description ? (
                  <Text className="text-sm text-slate-500">{option.description}</Text>
                ) : null}
              </Pressable>
            ))
          )}
        </View>
      ) : null}
    </View>
  );
}
