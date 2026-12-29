import { useState } from "react";
import { Button, Input, message } from "antd";
import { ThunderboltOutlined } from "@ant-design/icons";
import { getErrorMessage } from "../api";

export function PromptOptimizeTextArea({
  id,
  value = "",
  onChange,
  onOptimize,
  rows = 6,
  placeholder,
}: {
  id?: string;
  value?: string;
  onChange?: (value: string) => void;
  onOptimize: () => Promise<string | null>;
  rows?: number;
  placeholder?: string;
}) {
  const [optimizing, setOptimizing] = useState(false);

  const optimize = async () => {
    if (optimizing) return;
    setOptimizing(true);
    try {
      const next = await onOptimize();
      if (!next) return;
      onChange?.(next);
      message.success("已生成优化后的提示词");
    } catch (error) {
      message.error(getErrorMessage(error));
    } finally {
      setOptimizing(false);
    }
  };

  return (
    <div className="prompt-editor">
      <Input.TextArea
        id={id}
        value={value}
        onChange={(event) => onChange?.(event.target.value)}
        rows={rows}
        placeholder={placeholder}
        style={{ paddingBottom: 34 }}
      />
      <Button
        className="prompt-optimize-btn"
        size="small"
        type="text"
        icon={<ThunderboltOutlined />}
        loading={optimizing}
        onClick={() => void optimize()}
      >
        优化
      </Button>
    </div>
  );
}