using UnrealBuildTool;
using System.Collections.Generic;
public class RocCityEditorTarget : TargetRules
{
    public RocCityEditorTarget(TargetInfo Target) : base(Target)
    {
        Type = TargetType.Editor;
        DefaultBuildSettings = BuildSettingsVersion.V5;
        ExtraModuleNames.Add("RocCity");
    }
}
