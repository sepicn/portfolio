import { type ComponentType, type ComponentProps } from "react";
import { widgets } from "./widgets";

// All widget props are public, JSON-serializable values. Never serialize the
// surrounding page tree. On the server deployment Next owns hydration as usual.
function widget<K extends keyof typeof widgets>(name: K, block = false) {
  type Props = ComponentProps<(typeof widgets)[K]> & object;
  const Component = widgets[name] as ComponentType<Props>;
  const Tag = block ? "div" : "span";
  return function Interactive(props: Props) {
    const view = <Component {...props} />;
    if (process.env.NEXT_PUBLIC_GITHUB_PAGES !== "true") return view;
    return (
      <Tag className="contents" data-widget={name} data-props={JSON.stringify(props)}>
        {view}
      </Tag>
    );
  };
}

export const Analytics = widget("Analytics");
export const BackToTopLink = widget("BackToTopLink");
export const BelgradeClock = widget("BelgradeClock");
export const ReadProgress = widget("ReadProgress", true);
export const ConsentBanner = widget("ConsentBanner", true);
export const ConsentSettingsButton = widget("ConsentSettingsButton");
export const ContactForm = widget("ContactForm", true);
export const Hero3D = widget("Hero3D");
export const CountUp = widget("CountUp");
export const SectionRuler = widget("SectionRuler", true);
export const RevealContact = widget("RevealContact", true);
export const SmoothScroll = widget("SmoothScroll");
