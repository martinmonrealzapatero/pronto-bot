// A chef character coming in and doing its move, once (reduced motion: the resting pose).
import { useEffect, useRef, useState } from "react";
import { Animated, Easing } from "react-native";
import { chefArt, chefEntrance } from "./chef-art";

let runs = 0;
export function ChefCharacter({ chefKey, name, width, height, from }: { chefKey: string | null; name: string; width: number; height: number; from: number }) {
  const [run] = useState(() => ++runs);
  const way = chefEntrance(chefKey);
  const at = useRef(new Animated.Value(from)).current;
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) { at.setValue(0); return; }
    const step = way.steps ? way.ms / way.steps / 2 : 0;
    const go = Animated.parallel([
      Animated.timing(at, { toValue: 0, duration: way.ms, easing: Easing.bezier(0.22, 0.8, 0.3, 1), useNativeDriver: false }),
      Animated.sequence([...Array(way.steps)].flatMap(() => [
        Animated.timing(bob, { toValue: -5, duration: step, useNativeDriver: false }),
        Animated.timing(bob, { toValue: 0, duration: step, useNativeDriver: false }),
      ])),
    ]);
    go.start();
    return () => go.stop();
  }, []);
  return (
    <Animated.View style={{ transform: [{ translateX: Animated.multiply(at, way.x) }, { translateY: Animated.add(Animated.multiply(at, way.y), bob) }] }}>
      {/* A plain <img>: the web Image component doesn't show an SVG drawing. */}
      <img src={chefArt(chefKey, { run })} width={width} height={height} alt={name} style={{ display: "block" }} />
    </Animated.View>
  );
}
