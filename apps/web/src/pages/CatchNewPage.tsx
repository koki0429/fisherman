import { useEffect, useId, useRef, useState } from "react";
import type { SubmitEvent } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import type { SpotSummary } from "../../shared/api";
import { manilaToday } from "../../shared/date";
import {
  CATCH_BODY_RULE,
  CATCH_SIZE_RULE,
  CATCH_SPECIES_RULE,
  validateCreateCatch,
  type CreateCatchError,
  type CreateCatchField,
} from "../../shared/validation/catch";
import { ApiError, createCatch, fetchSpots } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { t, type MessageKey, type MessageParams } from "../i18n";

// 規則の理由ごとの文言（§4.8 の「入力の理由」）
const errorKeys: Record<CreateCatchError, MessageKey> = {
  required: "fieldRequired",
  // 画面は文字だけを送るので、通常は起きない
  invalid_type: "errorInvalidInput",
  invalid_char: "fieldInvalidChar",
  too_long: "fieldTooLong",
  too_many_bytes: "fieldTooManyBytes",
  invalid_date: "fieldInvalidDate",
  future_date: "fieldFutureDate",
  // 釣り場の ID の形が違う（選択肢から選ぶので、通常は起きない）
  invalid_value: "fieldSelectRequired",
  invalid_count: "fieldInvalidCount",
};

// 項目によって文言が違う理由
const fieldErrorKeys: Partial<
  Record<CreateCatchField, Partial<Record<CreateCatchError, MessageKey>>>
> = {
  spotId: { required: "fieldSelectRequired" },
  body: { invalid_char: "fieldInvalidCharMultiline" },
};

// 文字の上限（{max}）を出す項目
const maxParams: Partial<Record<CreateCatchField, MessageParams>> = {
  species: { max: CATCH_SPECIES_RULE.max },
  sizeText: { max: CATCH_SIZE_RULE.max },
  body: { max: CATCH_BODY_RULE.max },
};

// フォーカスを移す順番（画面の上から）
const FIELD_ORDER: readonly CreateCatchField[] = [
  "spotId",
  "caughtOn",
  "species",
  "sizeText",
  "count",
  "body",
];

// 数の欄の文字を送る値にする（空なら「なし」）
function countValue(value: string): number | null {
  return value === "" ? null : Number(value);
}

function fieldMessage(field: CreateCatchField, error: CreateCatchError): string {
  return t(fieldErrorKeys[field]?.[error] ?? errorKeys[error], maxParams[field]);
}

type SpotsState =
  { status: "loading" } | { status: "ready"; spots: SpotSummary[] } | { status: "error" };

type FieldErrors = Partial<Record<CreateCatchField, CreateCatchError>>;

// SCR-06 釣果の投稿（詳細設計 features.md §2.1 #37・§3.3・§4.7.2。編集は FR-012 で対象外）。
// 釣り場の選択肢は API-030 から作る（名前の順。?spotId= があれば、その釣り場を選んだ状態にする）
export function CatchNewPage() {
  const { handleApiError } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  // フィリピン時間の今日（釣った日の初めの値と上限）
  const [today] = useState(() => manilaToday(new Date()));
  const [spots, setSpots] = useState<SpotsState>({ status: "loading" });
  const [values, setValues] = useState<Record<CreateCatchField, string>>({
    spotId: "",
    caughtOn: today,
    species: "",
    sizeText: "",
    count: "",
    body: "",
  });
  const [errors, setErrors] = useState<FieldErrors>({});
  // だめな項目があったら、送るたびに最初のだめな項目にフォーカスを移す（毎回新しいオブジェクトにする）
  const [focusTarget, setFocusTarget] = useState<{ fields: CreateCatchField[] } | null>(null);
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState<MessageKey | null>(null);
  const id = useId();
  // 数の欄。読めない値（「1e」など）はブラウザが value を空にするので、validity.badInput で見分ける
  const countRef = useRef<HTMLInputElement>(null);
  const presetSpotId = searchParams.get("spotId");

  useEffect(() => {
    // アンマウント後に結果が届いても、React は状態の更新を無視するだけなので後始末は不要
    fetchSpots().then(
      (response) => {
        // 運営者には非表示の釣り場も返るが、非表示の釣り場には投稿できない（§4.6.2）ので選択肢に入れない
        const visible = response.spots
          .filter((spot) => !spot.hidden)
          .sort((a, b) => a.name.localeCompare(b.name, "ja"));
        setSpots({ status: "ready", spots: visible });
        // ?spotId= が一覧にあれば選ぶ（一覧にない ID は選ばない）
        if (presetSpotId !== null && visible.some((spot) => spot.id === presetSpotId)) {
          setValues((current) => ({ ...current, spotId: presetSpotId }));
        }
      },
      (error: unknown) => {
        try {
          // 401 → /login、同意前 → /welcome。ほかは投げ直されるので、ここで文言を出す
          handleApiError(error);
        } catch {
          setSpots({ status: "error" });
        }
      },
    );
  }, [handleApiError, presetSpotId]);

  useEffect(() => {
    if (focusTarget) {
      focusTarget.fields.map((field) => document.getElementById(`${id}-${field}`))[0]?.focus();
    }
  }, [focusTarget, id]);

  if (spots.status === "loading") {
    return (
      <>
        <h1>{t("catchNewTitle")}</h1>
        <p role="status">{t("loading")}</p>
      </>
    );
  }
  if (spots.status === "error") {
    return (
      <>
        <h1>{t("catchNewTitle")}</h1>
        <p role="alert">{t("errorUnknown")}</p>
      </>
    );
  }
  if (spots.spots.length === 0) {
    return (
      <>
        <h1>{t("catchNewTitle")}</h1>
        <p>{t("catchNoSpots")}</p>
        <p>
          <Link to="/map">{t("navMap")}</Link>
        </p>
      </>
    );
  }

  const fail = (error: unknown) => {
    if (error instanceof ApiError && error.status === 400) {
      // 釣り場が非表示にされた場合も含む（§4.7.2）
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
    const badCount = countRef.current?.validity.badInput === true;
    const result = validateCreateCatch(
      {
        spotId: values.spotId,
        caughtOn: values.caughtOn,
        species: values.species,
        sizeText: values.sizeText,
        // 数の欄が空なら「なし」。そのほかは数値にして規則で確かめる（1.5 などは規則が止める）。
        // 読めない値は空に見えるが「なし」にせず、NaN にして規則に止めてもらう（fieldInvalidCount）
        count: badCount ? Number.NaN : countValue(values.count),
        body: values.body,
      },
      today,
    );
    if (!result.ok) {
      setErrors(result.errors);
      setFocusTarget({ fields: FIELD_ORDER.filter((field) => result.errors[field] !== undefined) });
      return;
    }
    setErrors({});
    setPending(true);
    createCatch(result.value).then(() => {
      // タイムラインは開くたびに 1 ページ目から読むので、投稿がすぐ一番上に出る（§3.3）
      void navigate("/", { replace: true });
    }, fail);
  };

  // 項目の id・説明の id・理由の id と、入力欄に付ける属性
  const fieldProps = (field: CreateCatchField, help: boolean) => {
    const inputId = `${id}-${field}`;
    const describedBy = [
      help ? `${inputId}-help` : null,
      errors[field] === undefined ? null : `${inputId}-error`,
    ]
      .filter((value) => value !== null)
      .join(" ");
    return {
      id: inputId,
      name: field,
      value: values[field],
      "aria-invalid": errors[field] !== undefined,
      ...(describedBy === "" ? {} : { "aria-describedby": describedBy }),
      onChange: (event: { target: { value: string } }) => {
        const { value } = event.target;
        setValues((current) => ({ ...current, [field]: value }));
      },
    };
  };

  const fieldError = (field: CreateCatchField) => {
    const error = errors[field];
    return (
      error !== undefined && (
        <p id={`${id}-${field}-error`} role="alert">
          {fieldMessage(field, error)}
        </p>
      )
    );
  };

  const maxHelp = (field: CreateCatchField, max: number) => (
    <p id={`${id}-${field}-help`}>{t("fieldMaxHelp", { max })}</p>
  );

  return (
    <>
      <h1>{t("catchNewTitle")}</h1>
      {/* 規則は自分で確かめる（ブラウザの確かめは使わない。§4.7.2）。maxLength も使わない */}
      <form onSubmit={submit} noValidate>
        <p>
          <label htmlFor={`${id}-spotId`}>{t("catchSpotLabel")}</label>
          <select {...fieldProps("spotId", false)}>
            <option value="">{t("catchSpotPlaceholder")}</option>
            {spots.spots.map((spot) => (
              <option key={spot.id} value={spot.id}>
                {spot.name}
              </option>
            ))}
          </select>
        </p>
        {fieldError("spotId")}
        <p>
          <label htmlFor={`${id}-caughtOn`}>{t("catchCaughtOnLabel")}</label>
          <input type="date" max={today} {...fieldProps("caughtOn", false)} />
        </p>
        {fieldError("caughtOn")}
        <p>
          <label htmlFor={`${id}-species`}>{t("catchSpeciesLabel")}</label>
          <input type="text" {...fieldProps("species", true)} />
        </p>
        {maxHelp("species", CATCH_SPECIES_RULE.max)}
        {fieldError("species")}
        <p>
          <label htmlFor={`${id}-sizeText`}>{t("catchSizeLabel")}</label>
          <input type="text" {...fieldProps("sizeText", true)} />
        </p>
        {maxHelp("sizeText", CATCH_SIZE_RULE.max)}
        {fieldError("sizeText")}
        <p>
          <label htmlFor={`${id}-count`}>{t("catchCountLabel")}</label>
          <input
            type="number"
            min={1}
            max={999}
            step={1}
            ref={countRef}
            {...fieldProps("count", false)}
          />
        </p>
        {fieldError("count")}
        <p>
          <label htmlFor={`${id}-body`}>{t("catchBodyLabel")}</label>
          <textarea {...fieldProps("body", true)} />
        </p>
        {maxHelp("body", CATCH_BODY_RULE.max)}
        {fieldError("body")}
        <button
          type="submit"
          disabled={pending}
          aria-describedby={submitError ? `${id}-submit-error` : undefined}
        >
          {t("catchSubmit")}
        </button>
        {submitError && (
          <p id={`${id}-submit-error`} role="alert">
            {t(submitError)}
          </p>
        )}
      </form>
    </>
  );
}
