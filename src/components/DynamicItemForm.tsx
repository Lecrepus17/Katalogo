import React from 'react';
import {
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useTheme } from '../theme';
import {
  AcquisitionMetadata,
  CollectionTemplate,
  CustomFieldValue,
  ItemCondition,
  ItemStatus,
} from '../types/collection';
import { STATUS_LABELS } from './CatalogItemCard';

interface DynamicItemFormProps {
  template: CollectionTemplate;
  customFields: Record<string, CustomFieldValue>;
  onChangeField: (key: string, value: CustomFieldValue) => void;
  status: ItemStatus;
  onChangeStatus: (status: ItemStatus) => void;
  codigoBarras: string;
  onChangeBarcode: (value: string) => void;
  acquisition: AcquisitionMetadata;
  onChangeAcquisition: (patch: Partial<AcquisitionMetadata>) => void;
  suggestedBrands?: string[];
  onOpenBarcodeScanner?: () => void;
}

const CONDITION_OPTIONS: Array<{ value: ItemCondition; label: string }> = [
  { value: 'mint_sealed', label: 'Lacrada / Cheia' },
  { value: 'mint_empty', label: 'Vazia Perfeita' },
  { value: 'good', label: 'Boa' },
  { value: 'fair', label: 'Com Marcas' },
  { value: 'damaged', label: 'Amassada' },
];

export function DynamicItemForm({
  template,
  customFields,
  onChangeField,
  status,
  onChangeStatus,
  codigoBarras,
  onChangeBarcode,
  acquisition,
  onChangeAcquisition,
  suggestedBrands = [],
  onOpenBarcodeScanner,
}: DynamicItemFormProps) {
  const { colors } = useTheme();

  return (
    <View style={styles.container}>
      {/* Status do Colecionador */}
      <View style={styles.section}>
        <Text style={[styles.label, { color: colors.textSecondary }]}>Status na Coleção</Text>
        <View style={styles.chipsWrap}>
          {(['in_collection', 'wishlist', 'duplicate_trade'] as ItemStatus[]).map((st) => {
            const active = status === st;
            return (
              <TouchableOpacity
                key={st}
                onPress={() => onChangeStatus(st)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? colors.primarySoft : colors.surfaceElevated,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    { color: active ? colors.primary : colors.textSecondary },
                  ]}
                >
                  {STATUS_LABELS[st]}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </View>

      {/* Campos Dinâmicos do Template */}
      {template.fields.map((field) => {
        const val = customFields[field.key];
        const stringVal = Array.isArray(val)
          ? val.join(', ')
          : val !== undefined && val !== null
          ? String(val)
          : '';

        if (field.type === 'boolean') {
          return (
            <View key={field.key} style={[styles.switchRow, { borderColor: colors.border }]}>
              <Text style={[styles.label, { color: colors.text }]}>{field.label}</Text>
              <Switch
                value={Boolean(val)}
                onValueChange={(next) => onChangeField(field.key, next)}
                trackColor={{ false: colors.border, true: colors.primary }}
              />
            </View>
          );
        }

        if (field.type === 'select' && field.options?.length) {
          return (
            <View key={field.key} style={styles.section}>
              <Text style={[styles.label, { color: colors.textSecondary }]}>{field.label}</Text>
              <View style={styles.chipsWrap}>
                {field.options.map((opt) => {
                  const active = stringVal === opt;
                  return (
                    <TouchableOpacity
                      key={opt}
                      onPress={() => onChangeField(field.key, active ? '' : opt)}
                      style={[
                        styles.chip,
                        {
                          backgroundColor: active ? colors.primarySoft : colors.surfaceElevated,
                          borderColor: active ? colors.primary : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.chipText,
                          { color: active ? colors.primary : colors.textSecondary },
                        ]}
                      >
                        {opt}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          );
        }

        return (
          <View key={field.key} style={styles.section}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>
              {field.label}
              {field.required ? ' *' : ''}
            </Text>
            <TextInput
              value={stringVal}
              onChangeText={(txt) => {
                if (field.type === 'multiselect') {
                  onChangeField(
                    field.key,
                    txt
                      .split(',')
                      .map((s) => s.trim())
                      .filter(Boolean)
                  );
                } else {
                  onChangeField(field.key, txt);
                }
              }}
              keyboardType={field.type === 'number' || field.type === 'currency' ? 'numeric' : 'default'}
              placeholder={field.placeholder || field.label}
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surfaceElevated,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />

            {field.key === 'marca' && suggestedBrands.length > 0 ? (
              <View style={styles.chipsWrap}>
                {suggestedBrands.slice(0, 8).map((brand) => (
                  <TouchableOpacity
                    key={brand}
                    onPress={() => onChangeField('marca', brand)}
                    style={[
                      styles.smallChip,
                      {
                        backgroundColor: colors.surface,
                        borderColor: colors.border,
                      },
                    ]}
                  >
                    <Text style={[styles.smallChipText, { color: colors.textSecondary }]}>
                      {brand}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            {field.key === 'volumeMl' ? (
              <View style={styles.chipsWrap}>
                {[250, 269, 310, 350, 355, 473, 500].map((ml) => (
                  <TouchableOpacity
                    key={ml}
                    onPress={() => onChangeField('volumeMl', ml)}
                    style={[
                      styles.smallChip,
                      {
                        backgroundColor:
                          Number(val) === ml ? colors.primarySoft : colors.surface,
                        borderColor: Number(val) === ml ? colors.primary : colors.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.smallChipText,
                        { color: Number(val) === ml ? colors.primary : colors.textSecondary },
                      ]}
                    >
                      {ml} mL
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}

      {/* Código de Barras */}
      <View style={styles.section}>
        <View style={styles.rowBetween}>
          <Text style={[styles.label, { color: colors.textSecondary }]}>
            Código de Barras (EAN/UPC)
          </Text>
          {onOpenBarcodeScanner ? (
            <TouchableOpacity onPress={onOpenBarcodeScanner}>
              <Text style={[styles.linkText, { color: colors.primary }]}>Escanear</Text>
            </TouchableOpacity>
          ) : null}
        </View>
        <TextInput
          value={codigoBarras}
          onChangeText={onChangeBarcode}
          placeholder="Opcional (ex: 7894900011517)"
          placeholderTextColor={colors.textMuted}
          keyboardType="number-pad"
          style={[
            styles.input,
            {
              backgroundColor: colors.surfaceElevated,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
        />
      </View>

      {/* Metadados Opcionais de Colecionador */}
      <View style={[styles.collectorBox, { borderColor: colors.border, backgroundColor: colors.surfaceMuted }]}>
        <Text style={[styles.sectionTitle, { color: colors.text }]}>
          Detalhes do Colecionador (Opcional)
        </Text>

        <View style={styles.twoCols}>
          <View style={styles.col}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Preço Pago (R$)</Text>
            <TextInput
              value={
                acquisition.precoPago !== undefined ? String(acquisition.precoPago) : ''
              }
              onChangeText={(txt) => {
                const n = parseFloat(txt.replace(',', '.'));
                onChangeAcquisition({ precoPago: Number.isFinite(n) ? n : undefined });
              }}
              keyboardType="decimal-pad"
              placeholder="0,00"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
          </View>
          <View style={styles.col}>
            <Text style={[styles.label, { color: colors.textSecondary }]}>Local da Compra</Text>
            <TextInput
              value={acquisition.localCompra || ''}
              onChangeText={(txt) => onChangeAcquisition({ localCompra: txt })}
              placeholder="Mercado / Evento"
              placeholderTextColor={colors.textMuted}
              style={[
                styles.input,
                {
                  backgroundColor: colors.surface,
                  borderColor: colors.border,
                  color: colors.text,
                },
              ]}
            />
          </View>
        </View>

        <Text style={[styles.label, { color: colors.textSecondary }]}>Nota Pessoal (1 a 5)</Text>
        <View style={styles.chipsWrap}>
          {[1, 2, 3, 4, 5].map((star) => {
            const active = acquisition.notaPessoal === star;
            return (
              <TouchableOpacity
                key={star}
                onPress={() =>
                  onChangeAcquisition({ notaPessoal: active ? undefined : star })
                }
                style={[
                  styles.smallChip,
                  {
                    backgroundColor: active ? colors.accentSoft : colors.surface,
                    borderColor: active ? colors.accent : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.smallChipText,
                    { color: active ? colors.accent : colors.textSecondary },
                  ]}
                >
                  ★ {star}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.label, { color: colors.textSecondary }]}>Condição</Text>
        <View style={styles.chipsWrap}>
          {CONDITION_OPTIONS.map((opt) => {
            const active = acquisition.condicaoItem === opt.value;
            return (
              <TouchableOpacity
                key={opt.value}
                onPress={() =>
                  onChangeAcquisition({ condicaoItem: active ? undefined : opt.value })
                }
                style={[
                  styles.smallChip,
                  {
                    backgroundColor: active ? colors.primarySoft : colors.surface,
                    borderColor: active ? colors.primary : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.smallChipText,
                    { color: active ? colors.primary : colors.textSecondary },
                  ]}
                >
                  {opt.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Text style={[styles.label, { color: colors.textSecondary }]}>Observações</Text>
        <TextInput
          value={acquisition.observacoes || ''}
          onChangeText={(txt) => onChangeAcquisition({ observacoes: txt })}
          placeholder="Notas sobre origem, troca ou curiosidades"
          placeholderTextColor={colors.textMuted}
          multiline
          style={[
            styles.input,
            styles.multiline,
            {
              backgroundColor: colors.surface,
              borderColor: colors.border,
              color: colors.text,
            },
          ]}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  section: {
    gap: 6,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
  },
  linkText: {
    fontSize: 12,
    fontWeight: '800',
  },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
  multiline: {
    minHeight: 72,
    textAlignVertical: 'top',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  chip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  smallChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  smallChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  collectorBox: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  twoCols: {
    flexDirection: 'row',
    gap: 8,
  },
  col: {
    flex: 1,
    gap: 4,
  },
});
