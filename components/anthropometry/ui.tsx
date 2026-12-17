import { Button, ButtonText } from "@/components/ui/button";
import { ChevronDown, ChevronRight } from "lucide-react-native";
import { useState, type ReactNode } from "react";
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { palette as c } from "@/utils/anthropometry";

export const styles = StyleSheet.create({
  title: {
    color: c.text,
    fontSize: 18,
    lineHeight: 26,
    fontWeight: "700",
    marginTop: 8,
  },
  heading: { color: c.text, fontSize: 16, lineHeight: 24, fontWeight: "700" },
  text: { color: c.text, fontSize: 15, lineHeight: 22 },
  muted: { color: c.secondary, fontSize: 13, lineHeight: 20 },
  card: { backgroundColor: c.card, borderRadius: 14, padding: 15, gap: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
  },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  cell: { flexGrow: 1, flexBasis: "46%", minWidth: 120 },
  button: {
    backgroundColor: c.control,
    borderRadius: 12,
    minHeight: 44,
    padding: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  outline: {
    backgroundColor: "transparent",
    borderWidth: 1,
    borderColor: c.secondary,
  },
  selected: { backgroundColor: c.primary },
  value: { color: c.text, fontSize: 25, lineHeight: 34, fontWeight: "700" },
  dividerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    paddingVertical: 15,
    borderBottomColor: c.line,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
});
export function Card({ children }: { children: ReactNode }) {
  return <View style={styles.card}>{children}</View>;
}
export function State({
  title,
  description,
  loading,
  onRetry,
}: {
  title: string;
  description?: string;
  loading?: boolean;
  onRetry?: () => void;
}) {
  return (
    <Card>
      {loading && (
        <ActivityIndicator color={c.accent} accessibilityLabel="Carregando" />
      )}
      <Text style={styles.heading} accessibilityRole="header">
        {title}
      </Text>
      {description && <Text style={styles.muted}>{description}</Text>}
      {onRetry && <Action label="Tentar novamente" onPress={onRetry} />}
    </Card>
  );
}
export function Action({
  label,
  onPress,
  selected,
  disabled,
  stretch = false,
  variant = "solid",
  accessibilityLabel,
}: {
  label: string;
  onPress: () => void;
  selected?: boolean;
  disabled?: boolean;
  stretch?: boolean;
  variant?: "solid" | "outline";
  accessibilityLabel?: string;
}) {
  if (variant === "outline") {
    return (
      <Button
        variant="outline"
        size="lg"
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel ?? label}
        accessibilityState={{ selected, disabled }}
        isDisabled={disabled}
        onPress={onPress}
        style={[
          styles.button,
          styles.outline,
          selected && styles.selected,
          {
            height: "auto",
            flexGrow: stretch ? 1 : 0,
            borderColor: selected ? c.accent : c.secondary,
          },
        ]}
      >
        <ButtonText
          style={[
            styles.text,
            {
              flexShrink: 1,
              textAlign: "center",
              fontWeight: selected ? "700" : "500",
            },
          ]}
        >
          {label}
        </ButtonText>
      </Button>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        selected && styles.selected,
        {
          flexGrow: stretch ? 1 : 0,
          opacity: disabled ? 0.5 : pressed ? 0.7 : 1,
        },
      ]}
    >
      <Text style={[styles.text, { textAlign: "center" }]}>{label}</Text>
    </Pressable>
  );
}
export function Accordion({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  return (
    <Card>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        accessibilityState={{ expanded }}
        onPress={() => setExpanded((v) => !v)}
        style={{ minHeight: 44, gap: 8 }}
      >
        <View style={styles.row}>
          <Text style={[styles.heading, { flex: 1 }]}>{title}</Text>
          {expanded ? (
            <ChevronDown color={c.text} size={22} />
          ) : (
            <ChevronRight color={c.text} size={22} />
          )}
        </View>
        {subtitle && <Text style={styles.muted}>{subtitle}</Text>}
      </Pressable>
      {expanded && children}
    </Card>
  );
}
export function MetricPicker({
  items,
  value,
  onChange,
}: {
  items: { key: string; label: string }[];
  value: string;
  onChange: (key: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const label = items.find((item) => item.key === value)?.label ?? "";
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Selecionar indicador: ${label}`}
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen(true)}
        style={[styles.button, styles.outline, styles.row]}
      >
        <Text style={[styles.text, { flex: 1, fontSize: 16 }]}>{label}</Text>
        <ChevronDown color={c.text} />
      </Pressable>
      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={() => setOpen(false)}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: "#0009",
            justifyContent: "flex-end",
          }}
        >
          <Pressable
            accessibilityLabel="Fechar seleção"
            accessibilityRole="button"
            style={{ flex: 1 }}
            onPress={() => setOpen(false)}
          />
          <SafeAreaView
            edges={["bottom", "left", "right"]}
            style={{
              backgroundColor: c.card,
              borderTopLeftRadius: 24,
              borderTopRightRadius: 24,
              maxHeight: "75%",
              padding: 20,
            }}
          >
            <Text style={styles.heading}>Selecione o indicador</Text>
            <ScrollView
              style={{ marginVertical: 12 }}
              showsVerticalScrollIndicator={false}
            >
              {items.map((item) => (
                <Pressable
                  key={item.key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: item.key === value }}
                  onPress={() => {
                    onChange(item.key);
                    setOpen(false);
                  }}
                  style={styles.dividerRow}
                >
                  <Text
                    style={[
                      styles.text,
                      item.key === value && { color: c.accent },
                      { flex: 1 },
                    ]}
                  >
                    {item.label}
                  </Text>
                  {item.key === value && (
                    <Text style={{ color: c.accent }}>✓</Text>
                  )}
                </Pressable>
              ))}
            </ScrollView>
            <Action label="Fechar" onPress={() => setOpen(false)} />
          </SafeAreaView>
        </View>
      </Modal>
    </>
  );
}
