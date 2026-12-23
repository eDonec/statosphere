import { Amount } from "../components/controls/amount";
import { Digits } from "../components/controls/digits";
import { EchoField } from "../components/controls/echo-field";
import { GroupedSelect } from "../components/controls/grouped-select";
import { LateOptions } from "../components/controls/late-options";
import { Plans } from "../components/controls/plans";
import { RangeValueFirst } from "../components/controls/range-value-first";
import { RangeValueLast } from "../components/controls/range-value-last";

export default function Controls() {
  return (
    <>
      <h1>Controls</h1>
      <Digits />
      <EchoField />
      <Amount label="Number" type="number" />
      <Amount label="Plain" type="text" />
      <RangeValueFirst />
      <RangeValueLast />
      <Plans name="first" />
      <Plans name="second" />
      <LateOptions />
      <GroupedSelect start={'"q" & <x>'} />
      <GroupedSelect start="Extra small" />
    </>
  );
}
