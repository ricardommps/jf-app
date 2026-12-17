import type { EvolutionItem } from "@/types/anthropometry";
import {
  chartSegments,
  measured,
  number,
  palette as c,
  shortDate,
  timeline,
} from "@/utils/anthropometry";
import { useState } from "react";
import { Text, View } from "react-native";
import Svg, { Circle, Line, Polyline, Text as SvgText } from "react-native-svg";
import { Card, styles } from "./ui";

export default function EvolutionChart({
  item,
  label,
  unit,
}: {
  item: EvolutionItem;
  label: string;
  unit: string;
}) {
  const [width, setWidth] = useState(280);
  const points = timeline(item);
  const valid = points.filter((p) => measured(p.value));
  const values = valid.map((p) => p.value as number);
  const min = Math.min(...values),
    max = Math.max(...values);
  const range = max - min || Math.max(Math.abs(max) * 0.1, 1);
  const left = 35,
    right = Math.max(left, width - 35),
    top = 42,
    bottom = 200;
  const x = (point: (typeof points)[number]) =>
    points.length < 2
      ? width / 2
      : left + (points.indexOf(point) * (right - left)) / (points.length - 1);
  const y = (value: number) =>
    max === min
      ? (top + bottom) / 2
      : bottom - ((value - min) / range) * (bottom - top);
  const labelStep = Math.max(
    1,
    Math.ceil((points.length - 1) / Math.max(1, Math.floor(width / 85))),
  );
  const labelled = (index: number) =>
    index === points.length - 1 ||
    (index % labelStep === 0 && points.length - 1 - index >= labelStep);
  return (
    <Card>
      <Text style={styles.heading}>Evolução · {label}</Text>
      <View
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        accessible
        accessibilityLabel={`${label}. ${valid.length} medidas registradas. Os valores completos estão no histórico abaixo.`}
      >
        {valid.length ? (
          <Svg width="100%" height={250} viewBox={`0 0 ${width} 250`}>
            {[0, 1, 2, 3].map((index) => (
              <Line
                key={index}
                x1={16}
                x2={width - 16}
                y1={top + (index * (bottom - top)) / 3}
                y2={top + (index * (bottom - top)) / 3}
                stroke={c.line}
                strokeDasharray="4 4"
              />
            ))}
            {chartSegments(points)
              .filter((segment) => segment.length > 1)
              .map((segment, index) => (
                <Polyline
                  key={index}
                  points={segment
                    .map((p) => `${x(p)},${y(p.value as number)}`)
                    .join(" ")}
                  fill="none"
                  stroke="#9363FA"
                  strokeWidth={3}
                />
              ))}
            {points.map((point, index) =>
              measured(point.value) ? (
                <Circle
                  key={`${point.assessmentId}:${point.version}`}
                  cx={x(point)}
                  cy={y(point.value)}
                  r={5}
                  fill="#AA8AF5"
                />
              ) : null,
            )}
            {points.map((point, index) =>
              labelled(index) ? (
                <SvgText
                  key={index}
                  x={x(point)}
                  y={235}
                  fontSize={11}
                  textAnchor="middle"
                  fill={c.secondary}
                >
                  {shortDate(point.assessmentDate)}
                </SvgText>
              ) : null,
            )}
            {points.map((point, index) =>
              measured(point.value) && labelled(index) ? (
                <SvgText
                  key={index}
                  x={x(point)}
                  y={y(point.value) - 15}
                  fontSize={11}
                  textAnchor="middle"
                  fill={c.text}
                >
                  {number(point.value)}
                  {unit ? ` ${unit}` : ""}
                </SvgText>
              ) : null,
            )}
          </Svg>
        ) : (
          <Text style={[styles.muted, { paddingVertical: 30 }]}>
            Nenhuma medida registrada neste período.
          </Text>
        )}
      </View>
      <Text style={styles.muted}>
        {valid.length}{" "}
        {valid.length === 1
          ? "avaliação com medida registrada"
          : "avaliações com medida registrada"}
      </Text>
      {item.summary.missingCount > 0 && (
        <Text style={styles.muted}>
          Medidas ausentes não são consideradas zero e interrompem a linha do
          gráfico.
        </Text>
      )}
      {item.series.length > 1 && (
        <Text style={styles.muted}>
          Métodos diferentes são exibidos em segmentos separados.
        </Text>
      )}
    </Card>
  );
}
