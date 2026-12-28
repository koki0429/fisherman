import { useEffect, useId, useState } from "react";
import type { SubmitEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import {
  SPOT_NAME_RULE,
  validateCreateSpot,
  type CreateSpotError,
  type CreateSpotField,
} from "../../shared/validation/spot";
import { ApiError, createSpot } from "../api";
import { useAuth } from "../auth/AuthProvider";
import { t, type MessageKey } from "../i18n";

// 規則の理由ごとの文言（§4.8 の「入力の理由」）
const errorKeys: Record<CreateSpotError, MessageKey> = {
  required: "fieldRequired",
  // 画面は文字だけを送るので、通常は起きない
  invalid_type: "errorInvalidInput",
  invalid_char: "fieldInvalidChar",
  too_long: "fieldTooLong",
  too_many_bytes: "fieldTooManyBytes",
  invalid_lat: "fieldInvalidLat",
  invalid_lng: "fieldInvalidLng",
};

// フォーカスを移す順番（画面の上から）
const FIELD_ORDER: readonly CreateSpotField[] = ["lat", "lng", "name"];

// 緯度・経度の欄の文字を数にする。10 進の小数の形（-10.5、123 など）だけを数にし、ほかは NaN
// （"0x10"・"1e2"・空の欄を数にしない。範囲は validateCreateSpot が確かめる）
const DECIMAL = /^-?\d+(?:\.\d+)?$/u;

function coordinateValue(text: string): number {
  const trimmed = text.trim();
  return DECIMAL.test(trimmed) ? Number(trimmed) : Number.NaN;
}

type FieldErrors = Partial<Record<CreateSpotField, CreateSpotError>>;

// SCR-08 釣り場の登録（詳細設計 features.md §2.1 #51・§3.1・§4.7.2）。
// 位置は地図（SCR-05）で選んだ ?lat=&lng= を初めの値にする。地図の画面（F7）がまだないため、緯度・経度は
// 入力欄にし、地図を使わなくても登録できるようにした（§11 の 34）。F7 は、選んだ位置を ?lat=&lng= で渡すだけでよい
export function SpotNewPage() {
  const { handleApiError } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [values, setValues] = useState<Record<CreateSpotField, string>>(() => ({
    lat: searchParams.get("lat") ?? "",
    lng: searchParams.get("lng") ?? "",
    name: "",
  }));
  const [errors, setErrors] = useState<FieldErrors>({});
  // だめな項目があったら、送るたびに最初のだめな項目にフォーカスを移す（毎回新しいオブジェクトにする）
  const [focusTarget, setFocusTarget] = useState<{ field: CreateSpotField | undefined } | null>(
    null,
  );
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState<MessageKey | null>(null);
  const id = useId();

  useEffect(() => {
    if (focusTarget) {
      document.getElementById(`${id}-${focusTarget.field}`)?.focus();
    }
  }, [focusTarget, id]);

  const fail = (error: unknown) => {
    if (error instanceof ApiError && error.status === 429) {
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
    const result = validateCreateSpot({
      name: values.name,
      lat: coordinateValue(values.lat),
      lng: coordinateValue(values.lng),
    });
    if (!result.ok) {
      setErrors(result.errors);
      setFocusTarget({ field: FIELD_ORDER.find((field) => result.errors[field] !== undefined) });
      return;
    }
    setErrors({});
    setPending(true);
    createSpot(result.value).then((response) => {
      void navigate(`/spots/${encodeURIComponent(response.id)}`, { replace: true });
    }, fail);
  };

  // 項目の id・説明の id・理由の id と、入力欄に付ける属性（どの欄にも説明がある）
  const fieldProps = (field: CreateSpotField, help: string) => {
    const inputId = `${id}-${field}`;
    return {
      id: inputId,
      name: field,
      value: values[field],
      "aria-invalid": errors[field] !== undefined,
      "aria-describedby": errors[field] === undefined ? help : `${help} ${inputId}-error`,
      onChange: (event: { target: { value: string } }) => {
        const { value } = event.target;
        setValues((current) => ({ ...current, [field]: value }));
      },
    };
  };

  const fieldError = (field: CreateSpotField) => {
    const error = errors[field];
    return (
      error !== undefined && (
        <p id={`${id}-${field}-error`} role="alert">
          {t(errorKeys[error], { max: SPOT_NAME_RULE.max })}
        </p>
      )
    );
  };

  const positionHelpId = `${id}-position-help`;

  return (
    <>
      <h1>{t("spotNewTitle")}</h1>
      {/* 規則は自分で確かめる（ブラウザの確かめは使わない）。maxLength も使わない（§4.7.2） */}
      <form onSubmit={submit} noValidate>
        <fieldset>
          <legend>{t("spotPositionLabel")}</legend>
          <p id={positionHelpId}>{t("spotPositionHelp")}</p>
          <p>
            <label htmlFor={`${id}-lat`}>{t("spotLatLabel")}</label>
            <input type="text" inputMode="decimal" {...fieldProps("lat", positionHelpId)} />
          </p>
          {fieldError("lat")}
          <p>
            <label htmlFor={`${id}-lng`}>{t("spotLngLabel")}</label>
            <input type="text" inputMode="decimal" {...fieldProps("lng", positionHelpId)} />
          </p>
          {fieldError("lng")}
        </fieldset>
        <p>
          <label htmlFor={`${id}-name`}>{t("spotNameLabel")}</label>
          <input type="text" {...fieldProps("name", `${id}-name-help`)} />
        </p>
        <p id={`${id}-name-help`}>{t("fieldMaxHelp", { max: SPOT_NAME_RULE.max })}</p>
        {fieldError("name")}
        <button
          type="submit"
          disabled={pending}
          aria-describedby={submitError ? `${id}-submit-error` : undefined}
        >
          {t("spotNewSubmit")}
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
