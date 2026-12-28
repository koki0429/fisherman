import { useEffect, useId, useState } from "react";
import type { SubmitEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { SpotDetailResponse, SpotInfo } from "../../shared/api";
import { manilaToday } from "../../shared/date";
import { FEE_STATUSES, FISHING_STATUSES, INFO_SOURCES } from "../../shared/domain";
import {
  CHANGE_NOTE_RULE,
  FEE_NOTE_RULE,
  FISHING_NOTE_RULE,
  SOURCE_NOTE_RULE,
  validateUpdateSpot,
  type SpotInfoField,
  type SpotInfoKind,
  type UpdateSpotError,
  type UpdateSpotErrorKey,
} from "../../shared/validation/spot";
import { ApiError, fetchSpot, updateSpot } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { t, type MessageKey, type MessageParams } from "../i18n";
import { feeStatusLabel, fishingStatusLabel, infoSourceLabel } from "../i18n/labels";

type Spot = SpotDetailResponse["spot"];

// 空白のない長い釣り場の名前を、スマホの幅で折り返す（SCR-07 の h1 と同じ）
const nameStyle = { overflowWrap: "anywhere" } as const;

// 1 組（料金か釣りの可否）の入力欄の値。空は ""（送る前に規則が null にする）
type InfoValues = Record<SpotInfoField, string>;

interface FormValues {
  fee: InfoValues;
  fishing: InfoValues;
  // 変更の備考
  note: string;
}

type FieldErrors = Partial<Record<UpdateSpotErrorKey, UpdateSpotError>>;

// 組ごとの違い（値の一覧、メモ・内容を入れられる値、文言、文字の上限）
interface KindConfig {
  title: MessageKey;
  // 値のラジオ（値と文言）
  statuses: readonly { value: string; label: MessageKey }[];
  noteStatuses: readonly string[];
  noteLabel: MessageKey;
  noteMax: number;
}

const KIND_CONFIG: Record<SpotInfoKind, KindConfig> = {
  fee: {
    title: "feeTitle",
    statuses: FEE_STATUSES.map((value) => ({ value, label: feeStatusLabel[value] })),
    noteStatuses: ["paid"],
    noteLabel: "feeNoteLabel",
    noteMax: FEE_NOTE_RULE.max,
  },
  fishing: {
    title: "fishingTitle",
    statuses: FISHING_STATUSES.map((value) => ({ value, label: fishingStatusLabel[value] })),
    noteStatuses: ["conditional", "banned"],
    noteLabel: "fishingNoteLabel",
    noteMax: FISHING_NOTE_RULE.max,
  },
};

const KINDS: readonly SpotInfoKind[] = ["fee", "fishing"];

// 規則の理由ごとの文言（§4.8 の「入力の理由」）
const errorKeys: Record<UpdateSpotError, MessageKey> = {
  required: "fieldRequired",
  // 画面は文字だけを送り、version・値は API-032 の値なので、次の 3 つは通常は起きない
  invalid_type: "errorInvalidInput",
  invalid_version: "errorInvalidInput",
  invalid_value: "fieldSelectRequired",
  invalid_char: "fieldInvalidChar",
  too_long: "fieldTooLong",
  too_many_bytes: "fieldTooManyBytes",
  invalid_date: "fieldInvalidDate",
  future_date: "fieldFutureDate",
  not_allowed: "fieldNotAllowed",
  invalid_url: "fieldInvalidUrl",
};

// 項目によって文言が違う理由
const fieldErrorKeys: Partial<
  Record<UpdateSpotErrorKey, Partial<Record<UpdateSpotError, MessageKey>>>
> = {
  "fee.source": { required: "fieldSelectRequired" },
  "fishing.source": { required: "fieldSelectRequired" },
  "fishing.note": { invalid_char: "fieldInvalidCharMultiline" },
};

// 文字の上限（{max}）を出す項目
const maxParams: Partial<Record<UpdateSpotErrorKey, MessageParams>> = {
  "fee.note": { max: FEE_NOTE_RULE.max },
  "fee.sourceNote": { max: SOURCE_NOTE_RULE.max },
  "fishing.note": { max: FISHING_NOTE_RULE.max },
  "fishing.sourceNote": { max: SOURCE_NOTE_RULE.max },
  note: { max: CHANGE_NOTE_RULE.max },
};

const INFO_FIELDS: readonly SpotInfoField[] = [
  "status",
  "note",
  "source",
  "sourceNote",
  "sourceUrl",
  "checkedOn",
];

// フォーカスを移す順番（画面の上から）
const FIELD_ORDER: readonly UpdateSpotErrorKey[] = [
  ...KINDS.flatMap((kind) => INFO_FIELDS.map((field): UpdateSpotErrorKey => `${kind}.${field}`)),
  "note",
];

function fieldMessage(key: UpdateSpotErrorKey, error: UpdateSpotError): string {
  return t(fieldErrorKeys[key]?.[error] ?? errorKeys[error], maxParams[key]);
}

// API-032 の 1 組を入力欄の値にする（null は ""）
function infoValues(info: SpotInfo<string>): InfoValues {
  return {
    status: info.status,
    note: info.note ?? "",
    source: info.source ?? "",
    sourceNote: info.sourceNote ?? "",
    sourceUrl: info.sourceUrl ?? "",
    checkedOn: info.checkedOn ?? "",
  };
}

const EMPTY_DETAILS = { note: "", source: "", sourceNote: "", sourceUrl: "", checkedOn: "" };

interface SpotEditFormProps {
  spot: Spot;
  // 409 のあとの「読み込み直す」（API-032 を読み直し、入力を捨てる）
  onReload: () => void;
  // 保存の 404（ない・非表示にされた）
  onNotFound: () => void;
}

function SpotEditForm({ spot, onReload, onNotFound }: SpotEditFormProps) {
  const { handleApiError } = useAuth();
  const navigate = useNavigate();
  // フィリピン時間の今日（確認日の初めの値と上限）
  const [today] = useState(() => manilaToday(new Date()));
  const [values, setValues] = useState<FormValues>(() => ({
    fee: infoValues(spot.fee),
    fishing: infoValues(spot.fishing),
    note: "",
  }));
  const [errors, setErrors] = useState<FieldErrors>({});
  // だめな項目があったら、送るたびに最初のだめな項目にフォーカスを移す（毎回新しいオブジェクトにする）
  const [focusTarget, setFocusTarget] = useState<{ key: UpdateSpotErrorKey | undefined } | null>(
    null,
  );
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState<MessageKey | null>(null);
  const [conflict, setConflict] = useState(false);
  const id = useId();
  const inputId = (key: UpdateSpotErrorKey) => `${id}-${key.replace(".", "-")}`;

  useEffect(() => {
    if (focusTarget) {
      document.getElementById(`${id}-${String(focusTarget.key).replace(".", "-")}`)?.focus();
    }
  }, [focusTarget, id]);

  // 1 組の値を変える
  const updateInfo = (kind: SpotInfoKind, change: (current: InfoValues) => InfoValues) => {
    setValues((current) => ({ ...current, [kind]: change(current[kind]) }));
  };

  // 値を変えたとき: 未確認にしたら、その組のほかの欄を空にする。未確認以外にしたら、確認日が空なら今日にし、
  // メモ・内容を入れられない値ならメモ・内容を空にする（§4.7.2。押せない欄に値を残さない）
  const changeStatus = (kind: SpotInfoKind, status: string) => {
    const config = KIND_CONFIG[kind];
    updateInfo(kind, (current) =>
      status === "unknown"
        ? { status, ...EMPTY_DETAILS }
        : {
            ...current,
            status,
            note: config.noteStatuses.includes(status) ? current.note : "",
            checkedOn: current.checkedOn === "" ? today : current.checkedOn,
          },
    );
  };

  // 情報源を変えたとき: SNS 以外にしたら URL を空にする（§4.7.2）
  const changeSource = (kind: SpotInfoKind, source: string) => {
    updateInfo(kind, (current) => ({
      ...current,
      source,
      sourceUrl: source === "sns" ? current.sourceUrl : "",
    }));
  };

  const fail = (error: unknown) => {
    if (error instanceof ApiError && error.status === 404) {
      onNotFound();
      return;
    }
    if (error instanceof ApiError && error.status === 409) {
      // ほかのメンバーが先に保存した（§3.2）
      setConflict(true);
    } else if (error instanceof ApiError && error.status === 429) {
      // 今日の変更履歴の行数の上限（U-12。§3.6）。入力は残す
      setSubmitError("errorRateLimited");
    } else if (error instanceof ApiError && error.status === 400) {
      setSubmitError("errorInvalidInput");
    } else {
      try {
        handleApiError(error);
      } catch {
        setSubmitError("errorUnknown");
      }
    }
    setPending(false);
  };

  const submit = (event: SubmitEvent<HTMLFormElement>) => {
    event.preventDefault();
    setSubmitError(null);
    setConflict(false);
    const result = validateUpdateSpot(
      { version: spot.version, fee: values.fee, fishing: values.fishing, note: values.note },
      today,
    );
    if (!result.ok) {
      setErrors(result.errors);
      setFocusTarget({ key: FIELD_ORDER.find((key) => result.errors[key] !== undefined) });
      return;
    }
    setErrors({});
    setPending(true);
    updateSpot(spot.id, result.value).then((response) => {
      // 変わった項目がなければ、詳細の画面に「変更はありません。」を出してもらう
      void navigate(`/spots/${spot.id}`, {
        replace: true,
        state: response.changed === 0 ? { noChange: true } : null,
      });
    }, fail);
  };

  // 入力欄に付ける属性（id・説明・理由）
  const describe = (key: UpdateSpotErrorKey, help: string | null) => {
    const describedBy = [help, errors[key] === undefined ? null : `${inputId(key)}-error`]
      .filter((value) => value !== null)
      .join(" ");
    return {
      id: inputId(key),
      "aria-invalid": errors[key] !== undefined,
      ...(describedBy === "" ? {} : { "aria-describedby": describedBy }),
    };
  };

  const fieldError = (key: UpdateSpotErrorKey) => {
    const error = errors[key];
    return (
      error !== undefined && (
        <p id={`${inputId(key)}-error`} role="alert">
          {fieldMessage(key, error)}
        </p>
      )
    );
  };

  const maxHelp = (key: UpdateSpotErrorKey, max: number) => (
    <p id={`${inputId(key)}-help`}>{t("fieldMaxHelp", { max })}</p>
  );

  // 料金・釣りの可否の 1 組の欄
  const infoFields = (kind: SpotInfoKind) => {
    const config = KIND_CONFIG[kind];
    const group = values[kind];
    const unknown = group.status === "unknown";
    const noteEnabled = config.noteStatuses.includes(group.status);
    // 文字の欄を変える（値・情報源のほかの欄）
    const textChange =
      (field: "note" | "sourceNote" | "sourceUrl" | "checkedOn") =>
      (event: { target: { value: string } }) => {
        const { value } = event.target;
        updateInfo(kind, (current) => ({ ...current, [field]: value }));
      };
    return (
      <fieldset key={kind}>
        <legend>{t(config.title)}</legend>
        <p>
          {config.statuses.map(({ value, label }, index) => (
            <label key={value}>
              <input
                type="radio"
                name={`${id}-${kind}-status`}
                value={value}
                checked={group.status === value}
                // 理由のフォーカスを移す先は最初のラジオ
                {...(index === 0 ? describe(`${kind}.status`, null) : {})}
                onChange={() => {
                  changeStatus(kind, value);
                }}
              />
              {t(label)}
            </label>
          ))}
        </p>
        {fieldError(`${kind}.status`)}
        <p>
          <label htmlFor={inputId(`${kind}.note`)}>{t(config.noteLabel)}</label>
          {kind === "fishing" ? (
            <textarea
              {...describe(`${kind}.note`, `${inputId(`${kind}.note`)}-help`)}
              value={group.note}
              disabled={!noteEnabled}
              onChange={textChange("note")}
            />
          ) : (
            <input
              type="text"
              {...describe(`${kind}.note`, `${inputId(`${kind}.note`)}-help`)}
              value={group.note}
              disabled={!noteEnabled}
              onChange={textChange("note")}
            />
          )}
        </p>
        {maxHelp(`${kind}.note`, config.noteMax)}
        {fieldError(`${kind}.note`)}
        <p>
          <label htmlFor={inputId(`${kind}.source`)}>{t("sourceLabel")}</label>
          <select
            {...describe(`${kind}.source`, null)}
            value={group.source}
            disabled={unknown}
            onChange={(event) => {
              changeSource(kind, event.target.value);
            }}
          >
            <option value="">{t("sourcePlaceholder")}</option>
            {INFO_SOURCES.map((source) => (
              <option key={source} value={source}>
                {t(infoSourceLabel[source])}
              </option>
            ))}
          </select>
        </p>
        {fieldError(`${kind}.source`)}
        <p>
          <label htmlFor={inputId(`${kind}.sourceNote`)}>{t("sourceNoteLabel")}</label>
          <input
            type="text"
            {...describe(`${kind}.sourceNote`, `${inputId(`${kind}.sourceNote`)}-help`)}
            value={group.sourceNote}
            disabled={unknown}
            onChange={textChange("sourceNote")}
          />
        </p>
        {maxHelp(`${kind}.sourceNote`, SOURCE_NOTE_RULE.max)}
        {fieldError(`${kind}.sourceNote`)}
        {group.source === "sns" && (
          <>
            <p>
              <label htmlFor={inputId(`${kind}.sourceUrl`)}>{t("sourceUrlLabel")}</label>
              <input
                type="url"
                {...describe(`${kind}.sourceUrl`, `${inputId(`${kind}.sourceUrl`)}-help`)}
                value={group.sourceUrl}
                onChange={textChange("sourceUrl")}
              />
            </p>
            <p id={`${inputId(`${kind}.sourceUrl`)}-help`}>{t("sourceUrlHelp")}</p>
            {fieldError(`${kind}.sourceUrl`)}
          </>
        )}
        <p>
          <label htmlFor={inputId(`${kind}.checkedOn`)}>{t("checkedOnLabel")}</label>
          <input
            type="date"
            max={today}
            {...describe(`${kind}.checkedOn`, null)}
            value={group.checkedOn}
            disabled={unknown}
            onChange={textChange("checkedOn")}
          />
        </p>
        {fieldError(`${kind}.checkedOn`)}
      </fieldset>
    );
  };

  return (
    <>
      <h1>{t("spotEditTitle")}</h1>
      <p style={nameStyle}>{spot.name}</p>
      {/* 規則は自分で確かめる（ブラウザの確かめは使わない）。maxLength も使わない（§4.7.2） */}
      <form onSubmit={submit} noValidate>
        {KINDS.map(infoFields)}
        <p>
          <label htmlFor={inputId("note")}>{t("changeNoteLabel")}</label>
          <input
            type="text"
            {...describe("note", `${inputId("note")}-help`)}
            value={values.note}
            onChange={(event) => {
              const { value } = event.target;
              setValues((current) => ({ ...current, note: value }));
            }}
          />
        </p>
        {maxHelp("note", CHANGE_NOTE_RULE.max)}
        {fieldError("note")}
        <button
          type="submit"
          disabled={pending}
          aria-describedby={submitError ? `${id}-submit-error` : undefined}
        >
          {t("spotEditSubmit")}
        </button>{" "}
        <Link to={`/spots/${spot.id}`}>{t("cancel")}</Link>
        {submitError && (
          <p id={`${id}-submit-error`} role="alert">
            {t(submitError)}
          </p>
        )}
        {conflict && (
          <div role="alert">
            <p>{t("errorConflict")}</p>
            <button type="button" onClick={onReload}>
              {t("reload")}
            </button>
          </div>
        )}
      </form>
    </>
  );
}

type LoadState =
  | { status: "loading" }
  | { status: "ready"; spot: Spot }
  | { status: "notFound" }
  | { status: "error" };

function SpotEdit({ id }: { id: string }) {
  const { handleApiError } = useAuth();
  const [state, setState] = useState<LoadState>({ status: "loading" });
  // 読み込みの回数（「読み込み直す」で増やす。フォームはこれを key にして作り直し、入力を捨てる）
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    fetchSpot(id).then(
      (response) => {
        setState({ status: "ready", spot: response.spot });
      },
      (error: unknown) => {
        if (error instanceof ApiError && error.status === 404) {
          setState({ status: "notFound" });
          return;
        }
        try {
          // 401 → /login、同意前 → /welcome。ほかは投げ直されるので、ここで文言を出す
          handleApiError(error);
        } catch {
          setState({ status: "error" });
        }
      },
    );
  }, [handleApiError, id, generation]);

  if (state.status === "loading") {
    return (
      <>
        <h1>{t("spotEditTitle")}</h1>
        <p role="status">{t("loading")}</p>
      </>
    );
  }
  if (state.status === "notFound") {
    return (
      <>
        <h1>{t("spotNotFound")}</h1>
        <p>
          <Link to="/map">{t("backToMap")}</Link>
        </p>
      </>
    );
  }
  if (state.status === "error") {
    return (
      <>
        <h1>{t("spotEditTitle")}</h1>
        <p role="alert">{t("errorUnknown")}</p>
      </>
    );
  }
  return (
    <SpotEditForm
      key={generation}
      spot={state.spot}
      onReload={() => {
        setState({ status: "loading" });
        setGeneration((current) => current + 1);
      }}
      onNotFound={() => {
        setState({ status: "notFound" });
      }}
    />
  );
}

// SCR-09 釣り場の情報の編集（詳細設計 features.md §2.1 #52・§3.2・§4.2.3・§4.7.2）。
// 初めの値は API-032 の値。保存は API-033（読み込んだ時点の version を送る）。釣り場が変わったら作り直す
export function SpotEditPage() {
  const id = String(useParams().id);
  return <SpotEdit key={id} id={id} />;
}
