// "+ Food" in the Kitchen (Martin, 1 Jan): adding has its own button and its own box, so the search
// only searches. Several foods at once; the Kitchen adds them and says so, no chat.
import { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, TextInput, TextInputInstance, View } from "react-native";
import { Action, T, ring, ringRound } from "./ui";
import { color, font, glow, radius, size, space } from "./theme";

export function AddFoods({ first, busy, error, onAdd, onReceipt, onClose }: {
  first: string; busy: boolean; error: string; onAdd: (typed: string) => void; onReceipt: () => void; onClose: () => void;
}) {
  const [text, setText] = useState(first);
  const box = useRef<TextInputInstance>(null);
  useEffect(() => { const t = setTimeout(() => box.current?.focus(), 250); return () => clearTimeout(t); }, []);
  const [tried, setTried] = useState(false); // an older error on the Kitchen isn't about this
  const add = () => { if (ok) { setTried(true); onAdd(text.trim()); } };
  const ok = text.trim().length > 1 && !busy;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={s.scrim} onPress={onClose} accessibilityLabel="Close" />
      <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={[s.sheet, glow.panel]} accessibilityViewIsModal>
          <View style={s.head}>
            <Text style={s.title} accessibilityRole="header">Add food</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={onClose} style={({ focused }: any) => [s.x, ringRound(focused)]}><Text style={s.xText}>✕</Text></Pressable>
          </View>
          <TextInput ref={box} value={text} onChangeText={setText} placeholder="eggs, rice, tomatoes" placeholderTextColor={color.faint} maxLength={300}
            accessibilityLabel="Foods to add" returnKeyType="done" onSubmitEditing={add} style={s.input} />
          <T kind="small">Separate them with commas. Pronto estimates the dates.</T>
          {tried && !!error && !busy && <T style={{ color: color.danger }}>{error}</T>}
          <Action kind="strong" label={busy ? "Adding…" : "Add to my kitchen"} disabled={!ok} onPress={add} style={{ alignSelf: "stretch" }} />
          <Pressable accessibilityRole="button" onPress={onReceipt} style={({ focused }: any) => [s.link, ring(focused)]}><Text style={s.linkText}>Lots to add? Use a receipt  ›</Text></Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const s = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: "rgba(18,32,26,0.45)" },
  sheet: { backgroundColor: "#FFFFFF", borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space(5), paddingBottom: space(7), gap: space(3), width: "100%", maxWidth: 560, alignSelf: "center" },
  head: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  title: { fontFamily: font.display, fontSize: 26, color: color.text },
  x: { width: 44, height: 44, alignItems: "center", justifyContent: "center", marginRight: -space(2) },
  xText: { fontFamily: font.bodyBold, fontSize: 17, color: color.text },
  input: { minHeight: 54, borderWidth: 1.5, borderColor: color.edgeStrong, borderRadius: radius.m, paddingHorizontal: space(4), fontFamily: font.body, fontSize: 17, color: color.text },
  link: { minHeight: 44, alignItems: "center", justifyContent: "center" },
  linkText: { fontFamily: font.bodyBold, fontSize: size.s, color: color.mint },
});
