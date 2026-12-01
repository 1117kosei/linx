import React from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cn } from "@/lib/utils";
import { Text } from "./Text";

/**
 * 下から出るシート。NativeCN には Sheet がないので、同じ書き方（className と色の変数）で作ったもの。
 * 背景を押すか下の戻る操作で閉じる。
 */
function Sheet({ open, onClose, children, className }: {
  open: boolean; onClose: () => void; children: React.ReactNode; className?: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Modal visible={open} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView className="flex-1" behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <Pressable className="flex-1 bg-black/60" onPress={onClose} accessibilityLabel="閉じる" />
        <View
          className={cn("gap-3 rounded-t-[28px] border border-b-0 border-border bg-card px-5 pt-2.5", className)}
          style={{ paddingBottom: insets.bottom + 20 }}
        >
          <View className="mb-1 h-1.5 w-10 self-center rounded-full bg-muted-foreground/40" />
          {children}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function SheetTitle({ children, className }: { children: React.ReactNode; className?: string }) {
  return <Text className={cn("text-lg font-extrabold text-foreground", className)}>{children}</Text>;
}

function SheetDescription({ children, className }: { children: React.ReactNode; className?: string }) {
  return <Text className={cn("text-sm text-muted-foreground", className)}>{children}</Text>;
}

export { Sheet, SheetDescription, SheetTitle };
