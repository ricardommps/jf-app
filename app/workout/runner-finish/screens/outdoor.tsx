import { useIsFocused } from "@react-navigation/native";
import { useSession } from "@/contexts/Authentication";
import { useGarminShare } from "@/contexts/GarminShareContext";
import {
  getGarminActivity,
  resolveGarminActivity,
  finalizeGarminActivity,
} from "@/services/garmin-activities.service";
import {
  GarminActivityError,
  garminFinalizationPayload,
  formatGarminDate,
  type GarminEditableValues,
} from "@/utils/garmin-activity";

import { DistancePicker, TimePicker } from "@/components/picker-modal";
import Loading from "@/components/shared/loading";
import { Box } from "@/components/ui/box";
import { Button, ButtonText } from "@/components/ui/button";
import { HStack } from "@/components/ui/hstack";
import {
  HappyIcon,
  Icon,
  NeutralIcon,
  SadIcon,
  VeryHappyIcon,
  VerySadIcon,
} from "@/components/ui/icon";
import { Input, InputField, InputSlot } from "@/components/ui/input";
import { Pressable } from "@/components/ui/pressable";
import { Text } from "@/components/ui/text";
import { Textarea, TextareaInput } from "@/components/ui/textarea";
import { VStack } from "@/components/ui/vstack";
import { ThemeContext } from "@/contexts/theme-context";
import {
  convertMetersToKilometersFormat,
  convertPaceToSpeed,
  convertSecondsToHourMinuteFormat,
} from "@/utils/convertValues";
import { convertDate } from "@/utils/format-time";
import { zodResolver } from "@hookform/resolvers/zod";
import dayjs from "dayjs";
import { Redirect, useRouter } from "expo-router";
import { CalendarDays } from "lucide-react-native";
import { useContext, useEffect, useMemo, useState, useRef } from "react";
import { Controller, useForm } from "react-hook-form";
import {
  AppState,
  Modal,
  ScrollView,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { Calendar } from "react-native-calendars";
import { z } from "zod";

import {
  Toast,
  ToastDescription,
  ToastTitle,
  useToast,
} from "@/components/ui/toast";

import { ActivityMap } from "@/components/activity-map";
import Header from "@/components/header";
import {
  useStravaActivities,
  useStravaStatus,
} from "@/hooks/useConnectStrava/useConnectStrava";
import {
  finishedWorkout,
  getFinishedActivitiesDetails,
  updateFinished,
} from "@/services/finished.service";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { calendarBaseTheme } from "@/utils/calendar-base-theme";
import { FontAwesome5 } from "@expo/vector-icons";

const workoutSchema = z
  .object({
    workoutsId: z.string(),
    rpe: z.number().min(0).max(10).nullable(),
    trimp: z.number().nullable(),
    link: z.string(),
    linkstrava: z.string(),
    comments: z.string(),
    outdoor: z.boolean(),
    source: z.string().optional(),
    externalId: z.number().nullable().optional(),
    summaryPolyline: z.string().nullable().optional(),
    stravaActivityName: z.string().nullable().optional(),
    stravaActivityType: z.string().nullable().optional(),
    stravaSportType: z.string().nullable().optional(),
    stravaWorkoutType: z.number().nullable().optional(),
    stravaDeviceName: z.string().nullable().optional(),
    stravaTimezone: z.string().nullable().optional(),
    stravaStartDate: z.string().nullable().optional(),
    stravaStartDateLocal: z.string().nullable().optional(),
    elapsedTimeInSeconds: z.number().nullable().optional(),
    totalElevationGain: z.number().nullable().optional(),
    averageHeartrate: z.number().nullable().optional(),
    maxHeartrate: z.number().nullable().optional(),
    averageCadence: z.number().nullable().optional(),
    calories: z.number().nullable().optional(),
    startLatitude: z.number().nullable().optional(),
    startLongitude: z.number().nullable().optional(),
    endLatitude: z.number().nullable().optional(),
    endLongitude: z.number().nullable().optional(),
    locationLabel: z.string().nullable().optional(),
    locationCity: z.string().nullable().optional(),
    locationState: z.string().nullable().optional(),
    locationCountry: z.string().nullable().optional(),
    distanceInMeters: z.number().nonnegative().nullable(),
    durationInSeconds: z.number().nonnegative().nullable(),
    paceInSeconds: z.number().nullable(),
    executionDay: z
      .string()
      .min(1, "Data de realização do treino obrigatório")
      .refine((val) => val !== null && val !== "", {
        message: "Data de realização do treino obrigatório",
      }),
  })
  .superRefine((data, ctx) => {
    if (data.source === "garmin") return;
    if (data.distanceInMeters != null && data.distanceInMeters < 1)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["distanceInMeters"],
        message: "A distância deve ser maior que 0",
      });
    if (data.durationInSeconds != null && data.durationInSeconds < 1)
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["durationInSeconds"],
        message: "O tempo deve ser maior que 0",
      });
  });

type WorkoutFormData = z.infer<typeof workoutSchema>;

interface Props {
  safeId: string;
  titleStr?: string;
  subtitle?: string;
  editFinishedId?: string;
  garminActivityId?: string;
  workoutSource?: "workouts" | "workout";
}

type StravaImportedActivity = {
  id?: number;
  name?: string | null;
  type?: string | null;
  sport_type?: string | null;
  workout_type?: number | null;
  device_name?: string | null;
  timezone?: string | null;
  start_date?: string | null;
  start_date_local?: string | null;
  moving_time?: number | null;
  elapsed_time?: number | null;
  total_elevation_gain?: number | null;
  average_heartrate?: number | null;
  max_heartrate?: number | null;
  average_cadence?: number | null;
  calories?: number | null;
  distance?: number | null;
  location_city?: string | null;
  location_state?: string | null;
  location_country?: string | null;
  map?: {
    summary_polyline?: string | null;
  } | null;
  start_latlng?: [number, number] | null;
  end_latlng?: [number, number] | null;
};

const formatIntegerMetricLabel = (
  value?: number | null,
  suffix?: string,
): string => {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "-";
  }

  const formattedValue = new Intl.NumberFormat("pt-BR", {
    maximumFractionDigits: 0,
  }).format(Math.round(value));

  return suffix ? `${formattedValue} ${suffix}` : formattedValue;
};

function ImportedMetricLabel({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View className="mb-3 w-1/2 pr-2">
      <Text className="text-[12px] font-semibold tracking-[0.4px] text-[#818898]">
        {label}
      </Text>
      <Text className="mt-1 text-[20px] font-bold text-white">{value}</Text>
    </View>
  );
}

const OutdoorScreen = ({
  safeId,
  titleStr,
  subtitle,
  editFinishedId,
  garminActivityId,
  workoutSource,
}: Props) => {
  const router = useRouter();
  const toast = useToast();
  const { session, isLoading: sessionLoading } = useSession();
  const ownerId = session?.user.id;
  const owner = useRef(ownerId);
  owner.current = ownerId;
  const submitLock = useRef(false);
  const garminEdits = useRef<
    Partial<Record<keyof GarminEditableValues, boolean>>
  >({});
  const [garminFinishError, setGarminFinishError] = useState<string | null>(
    null,
  );
  const { clear: clearShare } = useGarminShare();
  const cache = useQueryClient();
  const isGarmin = !!garminActivityId && !editFinishedId;
  const focused = useIsFocused();
  const [foreground, setForeground] = useState(
    AppState.currentState === "active",
  );
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) =>
      setForeground(state === "active"),
    );
    return () => sub.remove();
  }, []);
  const hydratedGarmin = useRef<string | null>(null);
  const garmin = useQuery({
    queryKey: ["garmin-activities", ownerId, garminActivityId, "finish"],
    queryFn: async ({ signal }) => {
      const activity = await getGarminActivity(garminActivityId!, signal);
      if (["pending", "processing", "retry"].includes(activity.fileStatus)) {
        const resolved = await resolveGarminActivity(
          activity.prefill.link,
          signal,
        );
        return resolved.activity ?? activity;
      }
      return activity;
    },
    enabled: isGarmin && !!ownerId && !sessionLoading && focused && foreground,
    refetchInterval: (q) =>
      focused &&
      foreground &&
      q.state.data &&
      ["pending", "processing", "retry"].includes(q.state.data.fileStatus) &&
      q.state.dataUpdateCount < 12
        ? 10000
        : false,
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
  });

  const { colorMode }: any = useContext(ThemeContext);
  const isDarkMode = colorMode === "dark";

  const { data: stravaData } = useStravaStatus({enabled:!isGarmin});
  const isConnected = stravaData?.connected ?? false;

  const [modalVisible, setModalVisible] = useState(false);

  const [showDistancePicker, setDistanceShowPicker] = useState(false);
  const [showTimePicker, setTimeShowPicker] = useState(false);
  const [showPacePicker, setPaceShowPicker] = useState(false);

  const [isLoading, setIsLoading] = useState(false);
  const [toastId, setToastId] = useState<string>("");

  const [isImporting, setIsImporting] = useState(false);
  const [stravaImportMessage, setStravaImportMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [activityPolyline, setActivityPolyline] = useState<string | null>(null);

  const defaultValues = useMemo(
    () => ({
      rpe: isGarmin ? null : 0,
      trimp: isGarmin ? null : 0,
      link: "",
      linkstrava: "",
      comments: "",
      workoutsId: safeId,
      outdoor: true,
      source: "",
      externalId: null,
      summaryPolyline: null,
      stravaActivityName: null,
      stravaActivityType: null,
      stravaSportType: null,
      stravaWorkoutType: null,
      stravaDeviceName: null,
      stravaTimezone: null,
      stravaStartDate: null,
      stravaStartDateLocal: null,
      elapsedTimeInSeconds: null,
      totalElevationGain: null,
      averageHeartrate: null,
      maxHeartrate: null,
      averageCadence: null,
      calories: null,
      startLatitude: null,
      startLongitude: null,
      endLatitude: null,
      endLongitude: null,
      locationLabel: null,
      locationCity: null,
      locationState: null,
      locationCountry: null,
      distanceInMeters: isGarmin ? null : 0,
      durationInSeconds: isGarmin ? null : 0,
      paceInSeconds: isGarmin ? null : 0,
      executionDay: "",
    }),
    [safeId, isGarmin],
  );

  const {
    control,
    handleSubmit,
    setValue,
    reset,
    watch,
    formState: { errors, dirtyFields },
  } = useForm<WorkoutFormData>({
    resolver: zodResolver(workoutSchema),
    defaultValues,
  });

  useEffect(() => {
    const activity = garmin.data;
    if (!isGarmin || !activity || !ownerId) return;
    if (hydratedGarmin.current === `${ownerId}:${activity.id}`) {
      if (!dirtyFields.rpe && !garminEdits.current.rpe)
        setValue("rpe", activity.prefill.rpe);
      if (
        !dirtyFields.distanceInMeters &&
        !garminEdits.current.distanceInMeters
      )
        setValue("distanceInMeters", activity.prefill.distanceInMeters);
      if (
        !dirtyFields.durationInSeconds &&
        !garminEdits.current.durationInSeconds
      )
        setValue("durationInSeconds", activity.prefill.durationInSeconds);
      if (!dirtyFields.paceInSeconds && !garminEdits.current.paceInSeconds)
        setValue("paceInSeconds", activity.prefill.paceInSeconds);
      setValue("totalElevationGain", activity.metrics.ascentMeters);
      setValue("averageHeartrate", activity.metrics.averageHeartRate);
      setValue("averageCadence", activity.metrics.averageCadence);
      setValue("calories", activity.metrics.calories);
      return;
    }
    hydratedGarmin.current = `${ownerId}:${activity.id}`;
    garminEdits.current = {};
    reset({
      ...defaultValues,
      ...activity.prefill,
      comments: "",
      executionDay: activity.date ?? "",
      source: "garmin",
      elapsedTimeInSeconds: activity.metrics.elapsedSeconds,
      totalElevationGain: activity.metrics.ascentMeters,
      averageHeartrate: activity.metrics.averageHeartRate,
      maxHeartrate: activity.metrics.maxHeartRate,
      averageCadence: activity.metrics.averageCadence,
      calories: activity.metrics.calories,
      startLatitude: activity.metrics.startLatitude,
      startLongitude: activity.metrics.startLongitude,
    });
  }, [
    isGarmin,
    garmin.data,
    ownerId,
    reset,
    defaultValues,
    setValue,
    dirtyFields.rpe,
    dirtyFields.distanceInMeters,
    dirtyFields.durationInSeconds,
    dirtyFields.paceInSeconds,
  ]);

  const values = watch();
  const watchedExecutionDay = watch("executionDay");
  const distanceInMeters = watch("distanceInMeters");
  const durationInSeconds = watch("durationInSeconds");
  const paceInSeconds = watch("paceInSeconds");
  const watchedRpe = watch("rpe");
  const trimp = watch("trimp");
  const watchedLinkStrava = watch("linkstrava");
  const watchedTotalElevationGain = watch("totalElevationGain");
  const watchedAverageHeartrate = watch("averageHeartrate");
  const watchedAverageCadence = watch("averageCadence");
  const watchedCalories = watch("calories");
  const isEditing = Boolean(editFinishedId);
  const { data: editDetails, isLoading: isLoadingEdit } = useQuery({
    queryKey: ["finished-activity-details-edit", ownerId, editFinishedId],
    queryFn: () => getFinishedActivitiesDetails(editFinishedId as string),
    enabled: isEditing && !!ownerId,
  });

  useEffect(() => {
    if (!editDetails) return;
    const studentComment = editDetails.comments?.find(
      (comment) => !comment.isAdmin,
    );
    setValue(
      "executionDay",
      String(editDetails.executionDay ?? "").slice(0, 10),
    );
    setValue(
      "distanceInMeters",
      editDetails.distanceInMeters == null
        ? null
        : Number(editDetails.distanceInMeters),
    );
    setValue(
      "durationInSeconds",
      editDetails.durationInSeconds == null
        ? null
        : Number(editDetails.durationInSeconds),
    );
    setValue(
      "paceInSeconds",
      editDetails.paceInSeconds == null
        ? null
        : Number(editDetails.paceInSeconds),
    );
    setValue("source", editDetails.source ?? "");
    setValue("rpe", editDetails.rpe ?? null);
    setValue("trimp", Number(editDetails.trimp ?? 0));
    setValue("comments", studentComment?.content ?? "");
  }, [editDetails, setValue]);

  const { refetch: refetchStravaActivities } =
    useStravaActivities(watchedExecutionDay);

  const calendarProps = useMemo(() => {
    const baseTheme = { ...calendarBaseTheme };
    return {
      theme: { ...baseTheme },
    };
  }, []);

  const handleDayPress = (day: { dateString: string }) => {
    setValue("executionDay", day.dateString);
    setModalVisible(false);
  };

  const clearStravaFields = () => {
    setValue("distanceInMeters", 0);
    setValue("durationInSeconds", 0);
    setValue("paceInSeconds", 0);
    setValue("linkstrava", "");
    setValue("source", "");
    setValue("externalId", null);
    setValue("summaryPolyline", null);
    setValue("stravaActivityName", null);
    setValue("stravaActivityType", null);
    setValue("stravaSportType", null);
    setValue("stravaWorkoutType", null);
    setValue("stravaDeviceName", null);
    setValue("stravaTimezone", null);
    setValue("stravaStartDate", null);
    setValue("stravaStartDateLocal", null);
    setValue("elapsedTimeInSeconds", null);
    setValue("totalElevationGain", null);
    setValue("averageHeartrate", null);
    setValue("maxHeartrate", null);
    setValue("averageCadence", null);
    setValue("calories", null);
    setValue("startLatitude", null);
    setValue("startLongitude", null);
    setValue("endLatitude", null);
    setValue("endLongitude", null);
    setValue("locationLabel", null);
    setValue("locationCity", null);
    setValue("locationState", null);
    setValue("locationCountry", null);
    setActivityPolyline(null); // 👈 importante
  };

  // Atualize o handleImportFromStrava
  const handleImportFromStrava = async (event?: any) => {
    event?.stopPropagation?.();
    event?.preventDefault?.();

    if (!watchedExecutionDay) return;

    setIsImporting(true); // ✅ controle manual
    setStravaImportMessage(null);

    try {
      const { data } = await refetchStravaActivities();
      const importedActivity = data as StravaImportedActivity | null;

      if (!importedActivity || importedActivity.type !== "Run") {
        clearStravaFields();
        setStravaImportMessage({
          type: "error",
          text: "Nenhum treino de corrida encontrado para o dia informado.",
        });
        return;
      }

      const adjustedDistance = Math.round(
        Number(importedActivity.distance ?? 0) / 10,
      );

      let paceForPicker = 0;
      if (
        Number(importedActivity.moving_time ?? 0) > 0 &&
        Number(importedActivity.distance ?? 0) > 0
      ) {
        const distanceKm = Number(importedActivity.distance) / 1000;
        const totalPaceSeconds = Math.round(
          Number(importedActivity.moving_time) / distanceKm,
        );
        const paceMinutes = Math.floor(totalPaceSeconds / 60);
        const paceSeconds = totalPaceSeconds % 60;
        paceForPicker = paceMinutes * 100 + paceSeconds;
      }

      const locationParts = [
        importedActivity.location_city?.trim(),
        importedActivity.location_state?.trim(),
        importedActivity.location_country?.trim(),
      ].filter(Boolean);

      const locationLabel = locationParts.length
        ? locationParts.join(", ")
        : null;

      setValue("distanceInMeters", adjustedDistance);
      setValue("durationInSeconds", Number(importedActivity.moving_time ?? 0));
      setValue("paceInSeconds", paceForPicker);
      setValue(
        "linkstrava",
        `https://www.strava.com/activities/${importedActivity.id}`,
      );
      setValue("source", "strava");
      setValue("externalId", importedActivity.id ?? null);
      setValue(
        "summaryPolyline",
        importedActivity.map?.summary_polyline?.trim() ?? null,
      );
      setValue("stravaActivityName", importedActivity.name?.trim() ?? null);
      setValue("stravaActivityType", importedActivity.type?.trim() ?? null);
      setValue("stravaSportType", importedActivity.sport_type?.trim() ?? null);
      setValue("stravaWorkoutType", importedActivity.workout_type ?? null);
      setValue(
        "stravaDeviceName",
        importedActivity.device_name?.trim() ?? null,
      );
      setValue("stravaTimezone", importedActivity.timezone?.trim() ?? null);
      setValue("stravaStartDate", importedActivity.start_date ?? null);
      setValue(
        "stravaStartDateLocal",
        importedActivity.start_date_local ?? null,
      );
      setValue("elapsedTimeInSeconds", importedActivity.elapsed_time ?? null);
      setValue(
        "totalElevationGain",
        importedActivity.total_elevation_gain ?? null,
      );
      setValue("averageHeartrate", importedActivity.average_heartrate ?? null);
      setValue("maxHeartrate", importedActivity.max_heartrate ?? null);
      setValue("averageCadence", importedActivity.average_cadence ?? null);
      setValue("calories", importedActivity.calories ?? null);
      setValue("startLatitude", importedActivity.start_latlng?.[0] ?? null);
      setValue("startLongitude", importedActivity.start_latlng?.[1] ?? null);
      setValue("endLatitude", importedActivity.end_latlng?.[0] ?? null);
      setValue("endLongitude", importedActivity.end_latlng?.[1] ?? null);
      setValue("locationLabel", locationLabel);
      setValue("locationCity", importedActivity.location_city?.trim() ?? null);
      setValue(
        "locationState",
        importedActivity.location_state?.trim() ?? null,
      );
      setValue(
        "locationCountry",
        importedActivity.location_country?.trim() ?? null,
      );

      setActivityPolyline(importedActivity.map?.summary_polyline ?? null);

      setStravaImportMessage({
        type: "success",
        text: "Dados importados do Strava com sucesso ✅",
      });
    } catch {
      clearStravaFields(); // ✅ limpa quando der erro na requisição

      setStravaImportMessage({
        type: "error",
        text: "Erro ao importar dados do Strava.",
      });
    } finally {
      setIsImporting(false); // ✅ sempre limpa ao terminar
    }
  };
  async function onSubmit(data: WorkoutFormData) {
    if (submitLock.current) return;
    if (isGarmin) {
      if (
        !garmin.data ||
        !ownerId ||
        owner.current !== ownerId ||
        !workoutSource
      )
        return;
      submitLock.current = true;
      setGarminFinishError(null);
      setIsLoading(true);
      try {
        const saved = await finalizeGarminActivity(
          garminActivityId!,
          garminFinalizationPayload(safeId, workoutSource, garmin.data, data, {
            ...dirtyFields,
            ...garminEdits.current,
          }),
        );
        if (owner.current !== ownerId) return;
        clearShare();
        void cache.invalidateQueries({
          predicate: (q) =>
            [
              "history",
              "finishedHistory",
              "programs",
              "workoutsData",
              "workoutData",
              "flechinha-assistant",
            ].includes(String(q.queryKey[0])),
        });
        cache.removeQueries({ queryKey: ["garmin-activities", ownerId] });
        router.replace({
          pathname: "/activitie-details",
          params: { finishedId: String(saved.finishedId), source: "history" },
        } as any);
      } catch (error) {
        if (owner.current === ownerId) {
          const message =
            error instanceof GarminActivityError
              ? error.message
              : "Não foi possível finalizar o treino. Tente novamente.";
          setGarminFinishError(message);
          showNewToast(message);
        }
      } finally {
        submitLock.current = false;
        setIsLoading(false);
      }
      return;
    }
    submitLock.current = true;
    setIsLoading(true);
    try {
      const payload = Object.assign({}, data);
      payload.workoutsId = safeId;
      payload.distanceInMeters =
        payload.distanceInMeters == null
          ? null
          : Number(payload.distanceInMeters);
      payload.durationInSeconds =
        payload.durationInSeconds == null
          ? null
          : Number(payload.durationInSeconds);
      payload.rpe = payload.rpe == null ? null : Number(payload.rpe);
      payload.link = payload.link;
      payload.linkstrava = payload.linkstrava;
      payload.paceInSeconds =
        payload.paceInSeconds == null ? null : Number(payload.paceInSeconds);
      payload.executionDay = convertDate(payload.executionDay);
      if (isEditing) {
        await updateFinished(editFinishedId as string, payload);
        router.replace({
          pathname: "/activitie-details",
          params: { finishedId: editFinishedId, source: "history" },
        } as any);
        return;
      }
      const finished = await finishedWorkout(payload);

      router.push({
        pathname: "/shared",
        params: {
          id: String(finished.id),
          layout: "1",
          distanceInMeters: String(payload.distanceInMeters),
          durationInSeconds: String(payload.durationInSeconds),
          paceInSeconds: String(payload.paceInSeconds),
          rpe: String(payload.rpe),
          title: titleStr ?? "",
          subtitle: subtitle ?? "",
          trimp: String(payload.trimp ?? 0),
        },
      } as any);
    } catch (err) {
      const parsedError = err as Error;
      if (!toast.isActive(toastId)) {
        showNewToast(parsedError.message);
      }
    } finally {
      submitLock.current = false;
      setIsLoading(false);
    }
  }

  const showNewToast = (message: string) => {
    const newId = Math.random().toString();
    setToastId(newId);
    toast.show({
      id: newId,
      placement: "top",
      duration: 9000,
      render: ({ id }) => {
        const uniqueToastId = "toast-" + id;
        return (
          <Box className="mt-12">
            <Toast nativeID={uniqueToastId} action="error" variant="solid">
              <ToastTitle>Erro ao finalizar treino</ToastTitle>
              <ToastDescription>{message}</ToastDescription>
            </Toast>
          </Box>
        );
      },
    });
  };

  const colors = [
    {
      value: 10,
      color: "bg-red-600/60",
      label: "Extremamente pesado",
      icon: VerySadIcon,
    },
    { value: 9, color: "bg-orange-800/60", label: "", icon: SadIcon },
    { value: 8, color: "bg-orange-700/60", label: "", icon: SadIcon },
    {
      value: 7,
      color: "bg-orange-600/60",
      label: "Muito pesado",
      icon: SadIcon,
    },
    { value: 6, color: "bg-orange-500/60", label: "", icon: NeutralIcon },
    { value: 5, color: "bg-amber-400/60", label: "Pesado", icon: NeutralIcon },
    {
      value: 4,
      color: "bg-yellow-400/60",
      label: "Um pouquinho pesado",
      icon: NeutralIcon,
    },
    { value: 3, color: "bg-yellow-300/60", label: "Moderado", icon: HappyIcon },
    { value: 2, color: "bg-lime-400/60", label: "Leve", icon: VeryHappyIcon },
    {
      value: 1,
      color: "bg-green-500/60",
      label: "Muito Leve",
      icon: VeryHappyIcon,
    },
    {
      value: 0,
      color: "bg-green-600/60",
      label: "Repouso",
      icon: VeryHappyIcon,
    },
  ];

  useEffect(() => {
    const duration = values.durationInSeconds;
    const rpe = values.rpe;
    setValue(
      "trimp",
      duration != null && duration > 0 && rpe != null
        ? Number(((duration / 60) * rpe).toFixed(2))
        : isGarmin
          ? null
          : 0,
    );
  }, [values.durationInSeconds, values.rpe, isGarmin, setValue]);

  if (isGarmin && !sessionLoading && !session)
    return <Redirect href={"/(auth)/(login)" as any} />;
  if (
    isLoading ||
    isLoadingEdit ||
    (isGarmin && (sessionLoading || garmin.isPending))
  )
    return <Loading />;
  if (
    isGarmin &&
    ((garmin.isError && !garmin.data) || !garmin.data?.ready || !workoutSource)
  )
    return (
      <View className="flex-1 bg-black px-5">
        <Header title="Finalizar corrida" />
        <Text className="text-white my-6">
          {garmin.error instanceof GarminActivityError
            ? garmin.error.message
            : "Essa atividade ainda não está disponível para finalizar o treino."}
        </Text>
        <Button variant="outline" onPress={() => void garmin.refetch()}>
          <ButtonText>Tentar novamente</ButtonText>
        </Button>
        <Button
          variant="outline"
          onPress={() => router.replace("/garmin/activity" as any)}
        >
          <ButtonText>Voltar à seleção de treinos</ButtonText>
        </Button>
      </View>
    );

  return (
    <View className="flex-1 bg-black">
      <Header
        title={
          isGarmin ? "Finalizar corrida Garmin" : "Finalizar treino outdoor"
        }
      />
      <ScrollView>
        {isGarmin && (
          <Box className="mx-4 mt-3 rounded-xl bg-[#191b20] p-4">
            <Text className="text-white font-semibold">
              {garmin.data?.attribution}
            </Text>
            <Text className="text-typography-500">
              Realizada em {formatGarminDate(garmin.data?.date ?? null)}.
              Confira os dados antes de salvar.
            </Text>
            <Text className="text-typography-500">
              {garmin.data?.recordedRpe == null
                ? "PSE não informada pela Garmin. Você pode preencher abaixo."
                : `PSE registrada no relógio: ${garmin.data.recordedRpe.toLocaleString("pt-BR")}. Você pode ajustar abaixo.`}
            </Text>
            {garmin.data?.workoutFeel != null && (
              <Text className="text-typography-500">
                Sensação registrada no relógio: {garmin.data.workoutFeel}/100
              </Text>
            )}
          </Box>
        )}
        {isGarmin &&
          garmin.data &&
          ["pending", "processing", "retry"].includes(
            garmin.data.fileStatus,
          ) && (
            <Box className="mx-4 mt-3">
              <Text className="text-typography-500">
                A Garmin ainda está enviando os dados complementares. Se você já
                preencheu a PSE, sua escolha será mantida.
              </Text>
              <Button
                variant="outline"
                onPress={() => void garmin.refetch()}
                isDisabled={garmin.isFetching}
              >
                <ButtonText>Atualizar dados Garmin</ButtonText>
              </Button>
            </Box>
          )}
        <Box className="px-4 pt-2">
          <Pressable
            disabled={isGarmin}
            onPress={() => setModalVisible(true)}
            className="w-full"
          >
            <Box pointerEvents="none">
              <Text className="text-typography-600 text-base">
                Data de realização do treino
              </Text>
              <Input
                variant="rounded"
                className="border-0 bg-[#2b2b2b9d] rounded-md mt-1 mb-1 w-full"
                size="lg"
              >
                <InputField
                  editable={false}
                  value={
                    watchedExecutionDay
                      ? dayjs(watchedExecutionDay).format("DD/MM/YYYY")
                      : ""
                  }
                  placeholder="DD/MM/YYYY"
                  className="placeholder:text-typography-400"
                />
                <InputSlot className="pr-3">
                  <CalendarDays color="#4B5563" size={20} />
                </InputSlot>
              </Input>
            </Box>
          </Pressable>
          {errors.executionDay && (
            <Text className="text-red-500 text-sm mt-1">
              {errors.executionDay.message}
            </Text>
          )}
        </Box>
        {!isGarmin &&
          editDetails?.source !== "garmin" &&
          isConnected &&
          watchedExecutionDay && (
            <>
              <Box className="px-4 pt-2">
                <TouchableOpacity
                  activeOpacity={0.8}
                  className="flex-row items-center justify-center bg-[#FC4C02] py-3 rounded-xl gap-2"
                  onPress={(e) => handleImportFromStrava(e)}
                  disabled={isImporting} // ✅ aqui
                >
                  <FontAwesome5 name="strava" size={18} color="#fff" />
                  <Text className="text-white font-semibold text-sm">
                    {isImporting
                      ? "Importando..."
                      : "Importar treino do Strava"}
                  </Text>
                </TouchableOpacity>

                {stravaImportMessage && (
                  <Text
                    className={`text-sm mt-2 text-center ${
                      stravaImportMessage.type === "success"
                        ? "text-green-400"
                        : "text-red-400"
                    }`}
                  >
                    {stravaImportMessage.text}
                  </Text>
                )}
              </Box>
              {activityPolyline && (
                <Box className="px-4 pt-4">
                  <ActivityMap encodedPolyline={activityPolyline} />
                </Box>
              )}
              {watchedLinkStrava && (
                <Box className="px-4 pt-2">
                  <Text className="text-typography-600 text-base mb-1">
                    Link do Strava
                  </Text>
                  <Controller
                    control={control}
                    name="linkstrava"
                    render={({ field: { onChange, value } }) => (
                      <Input
                        variant="rounded"
                        className="border-0 bg-[#2b2b2b9d] rounded-md mt-1 mb-1 w-full"
                        size="lg"
                        isDisabled
                      >
                        <InputField
                          editable
                          value={value}
                          onChangeText={onChange}
                          placeholder="Link do Strava"
                          className="placeholder:text-typography-400"
                          autoComplete="off"
                          autoCapitalize="none"
                          autoCorrect={false}
                        />
                      </Input>
                    )}
                  />
                </Box>
              )}
              {watchedLinkStrava && (
                <Box className="px-4 pt-3">
                  <Text className="text-typography-600 text-base mb-2">
                    Dados importados do Strava
                  </Text>
                  <View className="rounded-xl bg-[#191b20] px-4 py-4">
                    <View className="flex-row flex-wrap">
                      <ImportedMetricLabel
                        label="GANHO DE ELEVAÇÃO"
                        value={formatIntegerMetricLabel(
                          watchedTotalElevationGain,
                          "m",
                        )}
                      />
                      <ImportedMetricLabel
                        label="FC MÉDIA"
                        value={formatIntegerMetricLabel(
                          watchedAverageHeartrate,
                          "bpm",
                        )}
                      />
                      <ImportedMetricLabel
                        label="CADÊNCIA"
                        value={formatIntegerMetricLabel(
                          typeof watchedAverageCadence === "number"
                            ? watchedAverageCadence * 2
                            : null,
                          "spm",
                        )}
                      />
                      <ImportedMetricLabel
                        label="CALORIAS"
                        value={formatIntegerMetricLabel(watchedCalories)}
                      />
                    </View>
                  </View>
                </Box>
              )}
            </>
          )}
        {isGarmin && (
          <Box className="px-4 pt-4">
            <View className="rounded-xl bg-[#191b20] px-4 py-4">
              <View className="flex-row flex-wrap">
                <ImportedMetricLabel
                  label="GANHO DE ELEVAÇÃO"
                  value={formatIntegerMetricLabel(
                    watchedTotalElevationGain,
                    "m",
                  )}
                />
                <ImportedMetricLabel
                  label="FC MÉDIA"
                  value={formatIntegerMetricLabel(
                    watchedAverageHeartrate,
                    "bpm",
                  )}
                />
                <ImportedMetricLabel
                  label="CADÊNCIA"
                  value={formatIntegerMetricLabel(watchedAverageCadence, "spm")}
                />
                <ImportedMetricLabel
                  label="CALORIAS"
                  value={formatIntegerMetricLabel(watchedCalories)}
                />
              </View>
            </View>
          </Box>
        )}
        <Box className="px-4 pt-5">
          <Text className="text-typography-600 text-base mb-1">
            Link do relógio
          </Text>
          <Controller
            control={control}
            name="link"
            render={({ field: { onChange, value } }) => (
              <Input
                variant="rounded"
                className="border-0 bg-[#2b2b2b9d] rounded-md mt-1 mb-1 w-full"
                size="lg"
              >
                <InputField
                  editable={!isGarmin}
                  value={value}
                  onChangeText={onChange}
                  placeholder="Cole o link da atividade"
                  className="placeholder:text-typography-400"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </Input>
            )}
          />
        </Box>
        {/* Campo de distância */}
        <Box className="px-4 pt-2">
          <Pressable
            className="w-full"
            onPress={() => setDistanceShowPicker(true)}
            disabled={isImporting}
          >
            <Box pointerEvents="none">
              <Text className="text-typography-600 text-base">
                Distância (km)
              </Text>
              <Input
                variant="rounded"
                className="border-0 bg-[#2b2b2b9d] rounded-md mt-1 mb-1 w-full"
                size="lg"
              >
                <InputField
                  editable={false}
                  value={
                    distanceInMeters == null
                      ? "Não informado"
                      : convertMetersToKilometersFormat(distanceInMeters)
                  }
                  className="placeholder:text-typography-400"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </Input>
            </Box>
          </Pressable>
          {errors.distanceInMeters && (
            <Text className="text-red-500 text-sm mt-1">
              {errors.distanceInMeters.message}
            </Text>
          )}
        </Box>
        {/* Campo de duração */}
        <Box className="px-4 pt-2">
          <Pressable
            className="w-full"
            onPress={() => setTimeShowPicker(true)}
            disabled={isImporting}
          >
            <Box pointerEvents="none">
              <Text className="text-typography-600 text-base">
                Duração (hh:mm:ss)
              </Text>
              <Input
                variant="rounded"
                className="border-0 bg-[#2b2b2b9d] rounded-md mt-1 mb-1 w-full"
                size="lg"
              >
                <InputField
                  editable={false}
                  value={
                    durationInSeconds == null
                      ? "Não informado"
                      : convertSecondsToHourMinuteFormat(durationInSeconds)
                  }
                  className="placeholder:text-typography-400"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </Input>
            </Box>
          </Pressable>
          {errors.durationInSeconds && (
            <Text className="text-red-500 text-sm mt-1">
              {errors.durationInSeconds.message}
            </Text>
          )}
        </Box>
        {/* Campo de pace */}
        <Box className="px-4 pt-2">
          <Pressable
            className="w-full"
            onPress={() => setPaceShowPicker(true)}
            disabled={isImporting}
          >
            <Box pointerEvents="none">
              <Text className="text-typography-600 text-base">Pace (km)</Text>
              <Input
                variant="rounded"
                className="border-0 bg-[#2b2b2b9d] rounded-md mt-1 mb-1 w-full"
                size="lg"
              >
                <InputField
                  editable={false}
                  value={
                    paceInSeconds == null
                      ? "Não informado"
                      : isGarmin
                        ? `${Math.floor(paceInSeconds / 100)}:${String(paceInSeconds % 100).padStart(2, "0")} min/km`
                        : convertPaceToSpeed(paceInSeconds)
                  }
                  className="placeholder:text-typography-400"
                  autoComplete="off"
                  autoCapitalize="none"
                  autoCorrect={false}
                />
              </Input>
            </Box>
          </Pressable>
          {errors.paceInSeconds && (
            <Text className="text-red-500 text-sm mt-1">
              {errors.paceInSeconds.message}
            </Text>
          )}
        </Box>
        {/* Comentários */}
        <Box className="px-4 pt-2">
          <Text className="text-typography-600 text-base mb-1">
            Comentários
          </Text>
          <Controller
            control={control}
            name="comments"
            render={({ field: { onChange, value } }) => (
              <Textarea className="border-0 bg-[#2b2b2b9d] rounded-md mt-1 mb-1 w-full">
                <TextareaInput
                  value={value}
                  onChangeText={onChange}
                  placeholder="Adicione suas observações sobre o treino..."
                  className="placeholder:text-typography-400"
                />
              </Textarea>
            )}
          />
        </Box>
        {/* Escala de esforço */}
        <VStack className="justify-center items-center pt-6">
          <VStack className="items-center mb-5 gap-2">
            <Text className="text-typography-700 font-semibold">
              Escala CR-10
            </Text>
            <Text className="text-typography-700 font-semibold">
              Percepção Subjetiva de Esforço(PSE)
            </Text>
          </VStack>
          {isGarmin && (
            <Text className="text-white mb-3">
              PSE selecionada:{" "}
              {watchedRpe == null
                ? "Não informada"
                : watchedRpe.toLocaleString("pt-BR")}
            </Text>
          )}
          {isGarmin && (
            <Button
              variant="outline"
              className="mb-4"
              onPress={() => {
                garminEdits.current.rpe = true;
                setValue("rpe", null, { shouldDirty: true });
              }}
            >
              <ButtonText>Deixar PSE sem informação</ButtonText>
            </Button>
          )}
          <VStack space="sm" className="items-start gap-1">
            {colors.map(({ value, color, label, icon }) => {
              const isSelected = watchedRpe === value;
              const baseStyle = `${color}/60 rounded-md w-16 h-10 justify-center items-center`;
              const selectedStyle = isSelected
                ? "border-2 border-black dark:border-white p-1"
                : "";

              return (
                <Pressable
                  key={value}
                  onPress={() => {
                    garminEdits.current.rpe = true;
                    setValue("rpe", value, { shouldDirty: true });
                  }}
                >
                  <HStack
                    className={`items-center gap-2 ${selectedStyle} ${color}`}
                  >
                    <Box className={`${baseStyle}`}>
                      <Text
                        className={`${
                          isDarkMode ? "text-white" : "text-typography-900"
                        } font-bold`}
                      >
                        {value}
                      </Text>
                    </Box>

                    <Text
                      className={`${
                        isDarkMode ? "text-white" : "text-typography-900"
                      } font-medium w-[210px]`}
                    >
                      {label}
                    </Text>
                    <Icon
                      as={icon}
                      size="xl"
                      className="text-background-700 mr-4"
                    />
                  </HStack>
                </Pressable>
              );
            })}
          </VStack>
        </VStack>
        <Box className="px-4 pt-5">
          <Text className="text-typography-600 text-base">Trimp</Text>
          <Input
            variant="rounded"
            className="border-0 bg-[#2b2b2b9d] rounded-md mt-1 mb-1 w-full"
            size="lg"
          >
            <InputField
              editable={false}
              value={trimp == null ? "Não informado" : String(trimp)}
              className="placeholder:text-typography-400"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </Input>
        </Box>
        {isGarmin && (
          <Box className="px-4 pt-5">
            {garminFinishError && (
              <Text accessibilityRole="alert" className="text-red-400 mb-3">
                {garminFinishError}
              </Text>
            )}
            <Button
              variant="outline"
              onPress={() => router.replace("/garmin/activity" as any)}
            >
              <ButtonText>Selecionar outro treino</ButtonText>
            </Button>
          </Box>
        )}
        <HStack className="gap-4 py-10 justify-end w-full px-4">
          <Button
            variant="outline"
            size="md"
            onPress={() => {
              if (isGarmin) {
                clearShare();
                router.replace("/(tabs)/(home)" as any);
              } else router.back();
            }}
          >
            <ButtonText>Fechar</ButtonText>
          </Button>
          <Button
            action="primary"
            size="md"
            onPress={(e) => {
              e?.stopPropagation?.();
              handleSubmit(onSubmit)();
            }}
          >
            <ButtonText>Salvar</ButtonText>
          </Button>
        </HStack>
      </ScrollView>

      {/* Modal do calendário */}
      <Modal visible={modalVisible} transparent animationType="fade">
        <TouchableWithoutFeedback onPress={() => setModalVisible(false)}>
          <Box className="flex-1 justify-center items-center bg-black/70">
            <TouchableWithoutFeedback>
              <Box className="bg-slate-700 m-6 rounded-2xl w-11/12 max-w-md shadow-2xl">
                <Calendar
                  onDayPress={handleDayPress}
                  markedDates={{
                    [watchedExecutionDay]: {
                      selected: true,
                      marked: true,
                      selectedColor: "#22c55e",
                    },
                  }}
                  {...calendarProps}
                />
                <HStack className="justify-end mt-4 gap-2 p-5">
                  <Button
                    onPress={() => {
                      setValue("executionDay", "");
                      setModalVisible(false);
                    }}
                    variant="outline"
                    size="sm"
                  >
                    <ButtonText>Limpar</ButtonText>
                  </Button>
                  <Button onPress={() => setModalVisible(false)} size="sm">
                    <ButtonText>Fechar</ButtonText>
                  </Button>
                </HStack>
              </Box>
            </TouchableWithoutFeedback>
          </Box>
        </TouchableWithoutFeedback>
      </Modal>

      <DistancePicker
        visible={showDistancePicker}
        onClose={() => setDistanceShowPicker(false)}
        onConfirm={(valueInMeters) => {
          garminEdits.current.distanceInMeters = true;
          setValue("distanceInMeters", Number(valueInMeters), {
            shouldDirty: true,
          });
          setDistanceShowPicker(false);
        }}
        initialValue={values.distanceInMeters ?? 0}
        title="Selecione a distância percorrida (km)"
      />

      <TimePicker
        visible={showTimePicker}
        onClose={() => setTimeShowPicker(false)}
        onConfirm={(value) => {
          garminEdits.current.durationInSeconds = true;
          setValue("durationInSeconds", Number(value), { shouldDirty: true });
          setTimeShowPicker(false);
        }}
        initialValue={values.durationInSeconds ?? 0}
      />

      {isGarmin ? (
        <TimePicker
          minutesOnly
          title="Pace médio (min:seg por km)"
          visible={showPacePicker}
          onClose={() => setPaceShowPicker(false)}
          initialValue={
            paceInSeconds == null
              ? 0
              : Math.floor(paceInSeconds / 100) * 60 + (paceInSeconds % 100)
          }
          onConfirm={(raw) => {
            const seconds = Number(raw);
            garminEdits.current.paceInSeconds = true;
            setValue(
              "paceInSeconds",
              Math.floor(seconds / 60) * 100 + (seconds % 60),
              { shouldDirty: true },
            );
            setPaceShowPicker(false);
          }}
        />
      ) : (
        <DistancePicker
          visible={showPacePicker}
          onClose={() => setPaceShowPicker(false)}
          onConfirm={(value) => {
            setValue("paceInSeconds", Number(value), { shouldDirty: true });
            setPaceShowPicker(false);
          }}
          initialValue={values.paceInSeconds ?? 0}
          title="Selecione o pace médio (km)"
        />
      )}
    </View>
  );
};

export default OutdoorScreen;
