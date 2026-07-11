"use strict";
Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
const express = require("express");
var lzString = { exports: {} };
var hasRequiredLzString;
function requireLzString() {
  if (hasRequiredLzString) return lzString.exports;
  hasRequiredLzString = 1;
  (function(module2) {
    var LZString = (function() {
      var f = String.fromCharCode;
      var keyStrBase64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
      var keyStrUriSafe = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+-$";
      var baseReverseDic = {};
      function getBaseValue(alphabet, character) {
        if (!baseReverseDic[alphabet]) {
          baseReverseDic[alphabet] = {};
          for (var i = 0; i < alphabet.length; i++) {
            baseReverseDic[alphabet][alphabet.charAt(i)] = i;
          }
        }
        return baseReverseDic[alphabet][character];
      }
      var LZString2 = {
        compressToBase64: function(input) {
          if (input == null) return "";
          var res = LZString2._compress(input, 6, function(a) {
            return keyStrBase64.charAt(a);
          });
          switch (res.length % 4) {
            // To produce valid Base64
            default:
            // When could this happen ?
            case 0:
              return res;
            case 1:
              return res + "===";
            case 2:
              return res + "==";
            case 3:
              return res + "=";
          }
        },
        decompressFromBase64: function(input) {
          if (input == null) return "";
          if (input == "") return null;
          return LZString2._decompress(input.length, 32, function(index) {
            return getBaseValue(keyStrBase64, input.charAt(index));
          });
        },
        compressToUTF16: function(input) {
          if (input == null) return "";
          return LZString2._compress(input, 15, function(a) {
            return f(a + 32);
          }) + " ";
        },
        decompressFromUTF16: function(compressed) {
          if (compressed == null) return "";
          if (compressed == "") return null;
          return LZString2._decompress(compressed.length, 16384, function(index) {
            return compressed.charCodeAt(index) - 32;
          });
        },
        //compress into uint8array (UCS-2 big endian format)
        compressToUint8Array: function(uncompressed) {
          var compressed = LZString2.compress(uncompressed);
          var buf = new Uint8Array(compressed.length * 2);
          for (var i = 0, TotalLen = compressed.length; i < TotalLen; i++) {
            var current_value = compressed.charCodeAt(i);
            buf[i * 2] = current_value >>> 8;
            buf[i * 2 + 1] = current_value % 256;
          }
          return buf;
        },
        //decompress from uint8array (UCS-2 big endian format)
        decompressFromUint8Array: function(compressed) {
          if (compressed === null || compressed === void 0) {
            return LZString2.decompress(compressed);
          } else {
            var buf = new Array(compressed.length / 2);
            for (var i = 0, TotalLen = buf.length; i < TotalLen; i++) {
              buf[i] = compressed[i * 2] * 256 + compressed[i * 2 + 1];
            }
            var result = [];
            buf.forEach(function(c) {
              result.push(f(c));
            });
            return LZString2.decompress(result.join(""));
          }
        },
        //compress into a string that is already URI encoded
        compressToEncodedURIComponent: function(input) {
          if (input == null) return "";
          return LZString2._compress(input, 6, function(a) {
            return keyStrUriSafe.charAt(a);
          });
        },
        //decompress from an output of compressToEncodedURIComponent
        decompressFromEncodedURIComponent: function(input) {
          if (input == null) return "";
          if (input == "") return null;
          input = input.replace(/ /g, "+");
          return LZString2._decompress(input.length, 32, function(index) {
            return getBaseValue(keyStrUriSafe, input.charAt(index));
          });
        },
        compress: function(uncompressed) {
          return LZString2._compress(uncompressed, 16, function(a) {
            return f(a);
          });
        },
        _compress: function(uncompressed, bitsPerChar, getCharFromInt) {
          if (uncompressed == null) return "";
          var i, value, context_dictionary = {}, context_dictionaryToCreate = {}, context_c = "", context_wc = "", context_w = "", context_enlargeIn = 2, context_dictSize = 3, context_numBits = 2, context_data = [], context_data_val = 0, context_data_position = 0, ii;
          for (ii = 0; ii < uncompressed.length; ii += 1) {
            context_c = uncompressed.charAt(ii);
            if (!Object.prototype.hasOwnProperty.call(context_dictionary, context_c)) {
              context_dictionary[context_c] = context_dictSize++;
              context_dictionaryToCreate[context_c] = true;
            }
            context_wc = context_w + context_c;
            if (Object.prototype.hasOwnProperty.call(context_dictionary, context_wc)) {
              context_w = context_wc;
            } else {
              if (Object.prototype.hasOwnProperty.call(context_dictionaryToCreate, context_w)) {
                if (context_w.charCodeAt(0) < 256) {
                  for (i = 0; i < context_numBits; i++) {
                    context_data_val = context_data_val << 1;
                    if (context_data_position == bitsPerChar - 1) {
                      context_data_position = 0;
                      context_data.push(getCharFromInt(context_data_val));
                      context_data_val = 0;
                    } else {
                      context_data_position++;
                    }
                  }
                  value = context_w.charCodeAt(0);
                  for (i = 0; i < 8; i++) {
                    context_data_val = context_data_val << 1 | value & 1;
                    if (context_data_position == bitsPerChar - 1) {
                      context_data_position = 0;
                      context_data.push(getCharFromInt(context_data_val));
                      context_data_val = 0;
                    } else {
                      context_data_position++;
                    }
                    value = value >> 1;
                  }
                } else {
                  value = 1;
                  for (i = 0; i < context_numBits; i++) {
                    context_data_val = context_data_val << 1 | value;
                    if (context_data_position == bitsPerChar - 1) {
                      context_data_position = 0;
                      context_data.push(getCharFromInt(context_data_val));
                      context_data_val = 0;
                    } else {
                      context_data_position++;
                    }
                    value = 0;
                  }
                  value = context_w.charCodeAt(0);
                  for (i = 0; i < 16; i++) {
                    context_data_val = context_data_val << 1 | value & 1;
                    if (context_data_position == bitsPerChar - 1) {
                      context_data_position = 0;
                      context_data.push(getCharFromInt(context_data_val));
                      context_data_val = 0;
                    } else {
                      context_data_position++;
                    }
                    value = value >> 1;
                  }
                }
                context_enlargeIn--;
                if (context_enlargeIn == 0) {
                  context_enlargeIn = Math.pow(2, context_numBits);
                  context_numBits++;
                }
                delete context_dictionaryToCreate[context_w];
              } else {
                value = context_dictionary[context_w];
                for (i = 0; i < context_numBits; i++) {
                  context_data_val = context_data_val << 1 | value & 1;
                  if (context_data_position == bitsPerChar - 1) {
                    context_data_position = 0;
                    context_data.push(getCharFromInt(context_data_val));
                    context_data_val = 0;
                  } else {
                    context_data_position++;
                  }
                  value = value >> 1;
                }
              }
              context_enlargeIn--;
              if (context_enlargeIn == 0) {
                context_enlargeIn = Math.pow(2, context_numBits);
                context_numBits++;
              }
              context_dictionary[context_wc] = context_dictSize++;
              context_w = String(context_c);
            }
          }
          if (context_w !== "") {
            if (Object.prototype.hasOwnProperty.call(context_dictionaryToCreate, context_w)) {
              if (context_w.charCodeAt(0) < 256) {
                for (i = 0; i < context_numBits; i++) {
                  context_data_val = context_data_val << 1;
                  if (context_data_position == bitsPerChar - 1) {
                    context_data_position = 0;
                    context_data.push(getCharFromInt(context_data_val));
                    context_data_val = 0;
                  } else {
                    context_data_position++;
                  }
                }
                value = context_w.charCodeAt(0);
                for (i = 0; i < 8; i++) {
                  context_data_val = context_data_val << 1 | value & 1;
                  if (context_data_position == bitsPerChar - 1) {
                    context_data_position = 0;
                    context_data.push(getCharFromInt(context_data_val));
                    context_data_val = 0;
                  } else {
                    context_data_position++;
                  }
                  value = value >> 1;
                }
              } else {
                value = 1;
                for (i = 0; i < context_numBits; i++) {
                  context_data_val = context_data_val << 1 | value;
                  if (context_data_position == bitsPerChar - 1) {
                    context_data_position = 0;
                    context_data.push(getCharFromInt(context_data_val));
                    context_data_val = 0;
                  } else {
                    context_data_position++;
                  }
                  value = 0;
                }
                value = context_w.charCodeAt(0);
                for (i = 0; i < 16; i++) {
                  context_data_val = context_data_val << 1 | value & 1;
                  if (context_data_position == bitsPerChar - 1) {
                    context_data_position = 0;
                    context_data.push(getCharFromInt(context_data_val));
                    context_data_val = 0;
                  } else {
                    context_data_position++;
                  }
                  value = value >> 1;
                }
              }
              context_enlargeIn--;
              if (context_enlargeIn == 0) {
                context_enlargeIn = Math.pow(2, context_numBits);
                context_numBits++;
              }
              delete context_dictionaryToCreate[context_w];
            } else {
              value = context_dictionary[context_w];
              for (i = 0; i < context_numBits; i++) {
                context_data_val = context_data_val << 1 | value & 1;
                if (context_data_position == bitsPerChar - 1) {
                  context_data_position = 0;
                  context_data.push(getCharFromInt(context_data_val));
                  context_data_val = 0;
                } else {
                  context_data_position++;
                }
                value = value >> 1;
              }
            }
            context_enlargeIn--;
            if (context_enlargeIn == 0) {
              context_enlargeIn = Math.pow(2, context_numBits);
              context_numBits++;
            }
          }
          value = 2;
          for (i = 0; i < context_numBits; i++) {
            context_data_val = context_data_val << 1 | value & 1;
            if (context_data_position == bitsPerChar - 1) {
              context_data_position = 0;
              context_data.push(getCharFromInt(context_data_val));
              context_data_val = 0;
            } else {
              context_data_position++;
            }
            value = value >> 1;
          }
          while (true) {
            context_data_val = context_data_val << 1;
            if (context_data_position == bitsPerChar - 1) {
              context_data.push(getCharFromInt(context_data_val));
              break;
            } else context_data_position++;
          }
          return context_data.join("");
        },
        decompress: function(compressed) {
          if (compressed == null) return "";
          if (compressed == "") return null;
          return LZString2._decompress(compressed.length, 32768, function(index) {
            return compressed.charCodeAt(index);
          });
        },
        _decompress: function(length, resetValue, getNextValue) {
          var dictionary = [], enlargeIn = 4, dictSize = 4, numBits = 3, entry = "", result = [], i, w, bits, resb, maxpower, power, c, data = { val: getNextValue(0), position: resetValue, index: 1 };
          for (i = 0; i < 3; i += 1) {
            dictionary[i] = i;
          }
          bits = 0;
          maxpower = Math.pow(2, 2);
          power = 1;
          while (power != maxpower) {
            resb = data.val & data.position;
            data.position >>= 1;
            if (data.position == 0) {
              data.position = resetValue;
              data.val = getNextValue(data.index++);
            }
            bits |= (resb > 0 ? 1 : 0) * power;
            power <<= 1;
          }
          switch (bits) {
            case 0:
              bits = 0;
              maxpower = Math.pow(2, 8);
              power = 1;
              while (power != maxpower) {
                resb = data.val & data.position;
                data.position >>= 1;
                if (data.position == 0) {
                  data.position = resetValue;
                  data.val = getNextValue(data.index++);
                }
                bits |= (resb > 0 ? 1 : 0) * power;
                power <<= 1;
              }
              c = f(bits);
              break;
            case 1:
              bits = 0;
              maxpower = Math.pow(2, 16);
              power = 1;
              while (power != maxpower) {
                resb = data.val & data.position;
                data.position >>= 1;
                if (data.position == 0) {
                  data.position = resetValue;
                  data.val = getNextValue(data.index++);
                }
                bits |= (resb > 0 ? 1 : 0) * power;
                power <<= 1;
              }
              c = f(bits);
              break;
            case 2:
              return "";
          }
          dictionary[3] = c;
          w = c;
          result.push(c);
          while (true) {
            if (data.index > length) {
              return "";
            }
            bits = 0;
            maxpower = Math.pow(2, numBits);
            power = 1;
            while (power != maxpower) {
              resb = data.val & data.position;
              data.position >>= 1;
              if (data.position == 0) {
                data.position = resetValue;
                data.val = getNextValue(data.index++);
              }
              bits |= (resb > 0 ? 1 : 0) * power;
              power <<= 1;
            }
            switch (c = bits) {
              case 0:
                bits = 0;
                maxpower = Math.pow(2, 8);
                power = 1;
                while (power != maxpower) {
                  resb = data.val & data.position;
                  data.position >>= 1;
                  if (data.position == 0) {
                    data.position = resetValue;
                    data.val = getNextValue(data.index++);
                  }
                  bits |= (resb > 0 ? 1 : 0) * power;
                  power <<= 1;
                }
                dictionary[dictSize++] = f(bits);
                c = dictSize - 1;
                enlargeIn--;
                break;
              case 1:
                bits = 0;
                maxpower = Math.pow(2, 16);
                power = 1;
                while (power != maxpower) {
                  resb = data.val & data.position;
                  data.position >>= 1;
                  if (data.position == 0) {
                    data.position = resetValue;
                    data.val = getNextValue(data.index++);
                  }
                  bits |= (resb > 0 ? 1 : 0) * power;
                  power <<= 1;
                }
                dictionary[dictSize++] = f(bits);
                c = dictSize - 1;
                enlargeIn--;
                break;
              case 2:
                return result.join("");
            }
            if (enlargeIn == 0) {
              enlargeIn = Math.pow(2, numBits);
              numBits++;
            }
            if (dictionary[c]) {
              entry = dictionary[c];
            } else {
              if (c === dictSize) {
                entry = w + w.charAt(0);
              } else {
                return null;
              }
            }
            result.push(entry);
            dictionary[dictSize++] = w + entry.charAt(0);
            enlargeIn--;
            w = entry;
            if (enlargeIn == 0) {
              enlargeIn = Math.pow(2, numBits);
              numBits++;
            }
          }
        }
      };
      return LZString2;
    })();
    if (module2 != null) {
      module2.exports = LZString;
    } else if (typeof angular !== "undefined" && angular != null) {
      angular.module("LZString", []).factory("LZString", function() {
        return LZString;
      });
    }
  })(lzString);
  return lzString.exports;
}
var lzStringExports = requireLzString();
var PressureUnit = /* @__PURE__ */ ((PressureUnit2) => {
  PressureUnit2["bar"] = "bar";
  PressureUnit2["psi"] = "psi";
  return PressureUnit2;
})(PressureUnit || {});
var ForceUnit = /* @__PURE__ */ ((ForceUnit2) => {
  ForceUnit2["kgf"] = "kgf";
  ForceUnit2["lbf"] = "lbf";
  return ForceUnit2;
})(ForceUnit || {});
var SpringRateUnit = /* @__PURE__ */ ((SpringRateUnit2) => {
  SpringRateUnit2["kgfmm"] = "kgf/mm";
  SpringRateUnit2["lbfin"] = "lbf/in";
  return SpringRateUnit2;
})(SpringRateUnit || {});
var LengthUnit = /* @__PURE__ */ ((LengthUnit2) => {
  LengthUnit2["cm"] = "cm";
  LengthUnit2["in"] = "in";
  return LengthUnit2;
})(LengthUnit || {});
var Upgrade = /* @__PURE__ */ ((Upgrade2) => {
  Upgrade2["na"] = "N/A";
  Upgrade2["stock"] = "Stock";
  Upgrade2["street"] = "Street";
  Upgrade2["sport"] = "Sport";
  Upgrade2["race"] = "Race";
  return Upgrade2;
})(Upgrade || {});
var LimitedUpgrade = /* @__PURE__ */ ((LimitedUpgrade2) => {
  LimitedUpgrade2["na"] = "N/A";
  LimitedUpgrade2["stock"] = "Stock";
  LimitedUpgrade2["sport"] = "Sport";
  LimitedUpgrade2["race"] = "Race";
  return LimitedUpgrade2;
})(LimitedUpgrade || {});
var TurboUpgrade = /* @__PURE__ */ ((TurboUpgrade2) => {
  TurboUpgrade2["na"] = "N/A";
  TurboUpgrade2["stock"] = "Stock";
  TurboUpgrade2["sport"] = "Sport";
  TurboUpgrade2["race"] = "Race";
  TurboUpgrade2["antilag"] = "Race Anti-lag";
  return TurboUpgrade2;
})(TurboUpgrade || {});
var RestrictorUpgrade = /* @__PURE__ */ ((RestrictorUpgrade2) => {
  RestrictorUpgrade2["na"] = "N/A";
  RestrictorUpgrade2["stock"] = "Stock Restrictor Plate";
  RestrictorUpgrade2["none"] = "No Restrictor Plate";
  RestrictorUpgrade2["removed"] = "Remove Restrictor";
  return RestrictorUpgrade2;
})(RestrictorUpgrade || {});
var FullUpgrade = /* @__PURE__ */ ((FullUpgrade2) => {
  FullUpgrade2["na"] = "N/A";
  FullUpgrade2["stock"] = "Stock";
  FullUpgrade2["street"] = "Street";
  FullUpgrade2["sport"] = "Sport";
  FullUpgrade2["race"] = "Race";
  FullUpgrade2["rally"] = "Rally";
  FullUpgrade2["drift"] = "Drift";
  FullUpgrade2["offroad"] = "Offroad";
  return FullUpgrade2;
})(FullUpgrade || {});
var TransmissionUpgrade = /* @__PURE__ */ ((TransmissionUpgrade2) => {
  TransmissionUpgrade2["stock"] = "Stock";
  TransmissionUpgrade2["sport"] = "Sport";
  TransmissionUpgrade2["street"] = "Street";
  TransmissionUpgrade2["race"] = "Race";
  TransmissionUpgrade2["raceSix"] = "Race Six Speed";
  TransmissionUpgrade2["raceSeven"] = "Race Seven Speed";
  TransmissionUpgrade2["raceEight"] = "Race Eight Speed";
  TransmissionUpgrade2["raceNine"] = "Race Nine Speed";
  TransmissionUpgrade2["raceTen"] = "Race Ten Speed";
  TransmissionUpgrade2["drift"] = "Drift Four Speed";
  return TransmissionUpgrade2;
})(TransmissionUpgrade || {});
var TireCompound = /* @__PURE__ */ ((TireCompound2) => {
  TireCompound2["stock"] = "Stock";
  TireCompound2["street"] = "Street";
  TireCompound2["sport"] = "Sport";
  TireCompound2["semiSlick"] = "Semi-Slick";
  TireCompound2["slick"] = "Slick";
  TireCompound2["drift"] = "Drift";
  TireCompound2["rally"] = "Rally";
  TireCompound2["offroad"] = "Offroad";
  TireCompound2["snow"] = "Snow";
  TireCompound2["drag"] = "Drag";
  TireCompound2["whitewall"] = "Vintage Whitewall";
  TireCompound2["vintage"] = "Vintage Race";
  return TireCompound2;
})(TireCompound || {});
var RimStyleType = /* @__PURE__ */ ((RimStyleType2) => {
  RimStyleType2["stock"] = "Stock";
  RimStyleType2["sport"] = "Sport";
  RimStyleType2["multiPiece"] = "Multi Piece";
  RimStyleType2["specialized"] = "Specialized";
  return RimStyleType2;
})(RimStyleType || {});
var TrackWidthType = /* @__PURE__ */ ((TrackWidthType2) => {
  TrackWidthType2["stock"] = "Stock";
  TrackWidthType2["first"] = "First";
  TrackWidthType2["second"] = "Second";
  TrackWidthType2["third"] = "Third";
  return TrackWidthType2;
})(TrackWidthType || {});
var DriveType = /* @__PURE__ */ ((DriveType2) => {
  DriveType2["stock"] = "Stock";
  DriveType2["fwd"] = "FWD";
  DriveType2["rwd"] = "RWD";
  DriveType2["awd"] = "AWD";
  return DriveType2;
})(DriveType || {});
function getFH6DefaultForm(version) {
  if (defaultFormMap[version]) {
    return defaultFormMap[version]();
  }
  return defaultFormMap.v1();
}
const defaultFormMap = {
  v1: getFH6DefaultFormV1
};
function getFH6DefaultFormV1() {
  return {
    make: "",
    model: "",
    tune: {
      tires: {
        front: "",
        rear: "",
        units: PressureUnit.bar
      },
      gears: {
        ratios: ["", "", "", "", "", "", "", "", "", "", ""],
        na: false
      },
      camber: {
        front: "",
        rear: ""
      },
      toe: {
        front: "",
        rear: ""
      },
      caster: "",
      arb: {
        front: "",
        rear: "",
        na: false
      },
      springs: {
        front: "",
        rear: "",
        units: SpringRateUnit.kgfmm,
        na: false
      },
      rideHeight: {
        front: "",
        rear: "",
        units: LengthUnit.cm,
        na: false
      },
      damping: {
        front: "",
        rear: "",
        na: false
      },
      bump: {
        front: "",
        rear: "",
        na: false
      },
      aero: {
        front: "",
        rear: "",
        units: ForceUnit.kgf,
        na: false
      },
      brake: {
        na: false,
        bias: "",
        pressure: ""
      },
      diff: {
        front: {
          accel: "",
          decel: ""
        },
        rear: {
          accel: "",
          decel: ""
        },
        center: "",
        na: false
      }
    },
    build: {
      conversions: {
        engine: "",
        drivetrain: DriveType.stock,
        aspiration: "",
        bodyKit: ""
      },
      engine: {
        intake: Upgrade.stock,
        intakeManifold: Upgrade.na,
        carburator: Upgrade.na,
        fuelSystem: Upgrade.stock,
        ignition: Upgrade.stock,
        exhaust: Upgrade.stock,
        camshaft: Upgrade.stock,
        valves: Upgrade.stock,
        displacement: Upgrade.stock,
        pistons: Upgrade.stock,
        turbo: TurboUpgrade.na,
        twinTurbo: TurboUpgrade.na,
        supercharger: LimitedUpgrade.na,
        centrifugalSupercharger: LimitedUpgrade.na,
        intercooler: Upgrade.stock,
        oilCooling: Upgrade.stock,
        flywheel: Upgrade.stock,
        motorAndBattery: Upgrade.na,
        restrictorPlate: RestrictorUpgrade.na
      },
      platformAndHandling: {
        brakes: Upgrade.stock,
        springs: FullUpgrade.stock,
        frontArb: Upgrade.stock,
        rearArb: Upgrade.stock,
        chassisReinforcement: Upgrade.stock,
        weightReduction: Upgrade.stock
      },
      drivetrain: {
        clutch: Upgrade.stock,
        transmission: TransmissionUpgrade.stock,
        driveline: Upgrade.stock,
        differential: FullUpgrade.stock
      },
      tiresAndRims: {
        compound: TireCompound.stock,
        width: {
          front: "",
          rear: ""
        },
        rimStyle: {
          front: {
            type: RimStyleType.stock,
            name: ""
          },
          rear: {
            type: RimStyleType.stock,
            name: ""
          }
        },
        rimSize: {
          front: "",
          rear: ""
        },
        trackWidth: {
          front: TrackWidthType.stock,
          rear: TrackWidthType.stock
        },
        profileSize: {
          front: TrackWidthType.stock,
          rear: TrackWidthType.stock
        }
      },
      aeroAndAppearance: {
        frontBumper: "",
        rearBumper: "",
        rearWing: "",
        sideSkirts: "",
        hood: ""
      }
    },
    stats: {
      pi: "700",
      classification: "A",
      hp: "",
      torque: "",
      weight: "",
      balance: "",
      topSpeed: "",
      zeroToSixty: "",
      zeroToHundred: "",
      shareCode: ""
    }
  };
}
const mangleValueMap = {
  Stock: "s",
  Street: "st",
  Sport: "sp",
  "Semi-Slick": "ss",
  Race: "r",
  "Race Anti-lag": "ral",
  Slick: "sl",
  Drift: "dr",
  Rally: "ra",
  Offroad: "o",
  Snow: "sn",
  Drag: "d",
  "Vintage Whitewall": "vw",
  "Vintage Race": "vr",
  "Multi Piece": "mp",
  Specialized: "spec",
  First: "1st",
  Second: "2nd",
  Third: "3rd",
  "Remove Restrictor": "rr",
  "No Restrictor Plate": "nrp",
  "Stock Restrictor Plate": "srp",
  "N/A": "na"
};
const VALUE_COUNT_BEFORE_TIRE_PROFILE_UPDATE = 98;
const VALUE_COUNT_BEFORE_MOTOR_AND_BATTERY_UPDATE = 100;
const TIRE_PROFILE_SIZE_INDEX = 38;
const MOTOR_AND_BATTERY_INDEX = 24;
function useFormEncoder(blankFormFactory) {
  function getBlankForm() {
    const blankForm = blankFormFactory();
    return blankForm;
  }
  const flattenedBlankForm = flattenForm(getBlankForm());
  const flattenedKeys = Object.keys(flattenedBlankForm);
  flattenedKeys.sort();
  const serializedDefaultForm = serializeFlatObject(flattenedBlankForm);
  function encode(form) {
    const flattened = flattenForm(form);
    const serialized = serializeFlatObject(flattened);
    if (serialized === serializedDefaultForm) return "";
    const compressed = lzStringExports.compressToBase64(serialized);
    return compressed;
  }
  function decode(encoded = "", useLegacyDeserialization = false) {
    const defaultForm = getBlankForm();
    if (!encoded) return defaultForm;
    const json = lzStringExports.decompressFromBase64(encoded);
    if (!json) {
      console.error("Decompressed string is empty");
      return defaultForm;
    }
    const flattened = deserializeFlatObject(json, flattenedKeys, useLegacyDeserialization);
    const form = unflattenFormInto(flattened, defaultForm);
    if (!form || !Object.keys(form).length) {
      throw new Error("Undefined or empty object.");
    }
    return form;
  }
  function flattenForm(object, path = []) {
    const keys = Object.keys(object);
    const flattened = {};
    keys.forEach((key) => {
      const value = object[key];
      const valuePath = [...path, key];
      const flattenedKey = valuePath.join(".");
      if (typeof value === "boolean" || typeof value === "string" || typeof value === "number" || Array.isArray(value)) {
        flattened[flattenedKey] = value;
      } else {
        const flattenedValue = flattenForm(value, valuePath);
        Object.keys(flattenedValue).forEach((valueKey) => {
          flattened[valueKey] = flattenedValue[valueKey];
        });
      }
    });
    return flattened;
  }
  function unflattenFormInto(source, target, path = []) {
    const keys = Object.keys(target);
    keys.forEach((key) => {
      const valuePath = [...path, key];
      const targetValue = target[key];
      if (typeof targetValue === "boolean" || typeof targetValue === "string" || typeof targetValue === "number" || Array.isArray(targetValue)) {
        const flattenedKey = valuePath.join(".");
        const sourceValue = source[flattenedKey];
        target[key] = sourceValue;
      } else {
        target[key] = unflattenFormInto(source, targetValue, valuePath);
      }
    });
    return target;
  }
  return {
    encode,
    decode
  };
}
const unmangleValueMap = Object.keys(mangleValueMap).reduce(
  (prev, cur) => ({
    ...prev,
    [mangleValueMap[cur]]: cur
  }),
  {}
);
function mangleValue(value) {
  if (typeof value === "boolean") return value ? "t" : "f";
  if (typeof value === "string" && value in mangleValueMap) return mangleValueMap[value];
  return value;
}
function unmangleValue(value) {
  if (value === "t") return true;
  if (value === "f") return false;
  if (typeof value === "string" && value in unmangleValueMap) {
    return unmangleValueMap[value];
  }
  return value;
}
function serializeFlatObject(flattenedObj) {
  const keys = Object.keys(flattenedObj);
  keys.sort();
  const values = [];
  keys.forEach((key) => {
    values.push(mangleValue(flattenedObj[key]));
  });
  return JSON.stringify(values);
}
function deserializeFlatObject(value, flattenedKeys, useLegacyDeserialization = false) {
  const values = JSON.parse(value);
  if (useLegacyDeserialization) {
    if (values.length === VALUE_COUNT_BEFORE_TIRE_PROFILE_UPDATE) {
      values.splice(TIRE_PROFILE_SIZE_INDEX, 0, "s", "s");
    }
    if (values.length === VALUE_COUNT_BEFORE_MOTOR_AND_BATTERY_UPDATE) {
      values.splice(MOTOR_AND_BATTERY_INDEX, 0, "na");
    }
  }
  const flattenedForm = {};
  flattenedKeys.forEach((key, index) => {
    flattenedForm[key] = unmangleValue(values[index]);
  });
  return flattenedForm;
}
const UNIT_PREFIX_METRIC = "M:";
const UNIT_PREFIX_IMPERIAL = "I:";
const KNOWN_VERSIONS = ["v1"];
class ValidationError extends Error {
  issues;
  constructor(issues) {
    super(`FH6 payload validation failed: ${issues.length} issue(s)`);
    this.name = "ValidationError";
    this.issues = issues;
  }
}
function isKnownVersion(version) {
  return KNOWN_VERSIONS.includes(version);
}
function getKnownVersions() {
  return KNOWN_VERSIONS;
}
function encodeFH6(payload, options = {}) {
  const version = options.version ?? "v1";
  if (!isKnownVersion(version)) {
    throw new ValidationError([{ path: "version", reason: `Unknown FH6 version "${version}"` }]);
  }
  const defaultForm = getFH6DefaultForm(version);
  const issues = [];
  const validated = validateAndMerge(payload, defaultForm, "", issues);
  if (issues.length > 0) {
    throw new ValidationError(issues);
  }
  const encoder = useFormEncoder(() => getFH6DefaultForm(version));
  const encodedBase64 = encoder.encode(validated);
  const prefix = options.unit === "Imperial" ? UNIT_PREFIX_IMPERIAL : UNIT_PREFIX_METRIC;
  const rawSegment = encodedBase64 ? `${prefix}${encodedBase64}` : "";
  const encoded = encodePathParam(rawSegment);
  const path = `/formatter/forza/horizon6/${version}/${encoded}`;
  const url = options.baseUrl ? `${trimTrailingSlash(options.baseUrl)}${path}` : path;
  return { encoded, url, version };
}
function trimTrailingSlash(s) {
  return s.endsWith("/") ? s.slice(0, -1) : s;
}
function encodePathParam(s) {
  return encodeURI(s).replace(/#/g, "%23").replace(/\?/g, "%3F").replace(/\//g, "%2F");
}
class DecodeError extends Error {
  constructor(message = "The encoded string could not be decoded.") {
    super(message);
    this.name = "DecodeError";
  }
}
function decodeFH6(encoded, options = {}) {
  const version = options.version ?? "v1";
  if (!isKnownVersion(version)) {
    throw new DecodeError(`Unknown FH6 version "${version}".`);
  }
  if (typeof encoded !== "string") {
    throw new DecodeError("Encoded value must be a string.");
  }
  const decodedUri = uriDecodeTolerant(encoded);
  const { unit, stripped } = stripUnitPrefix(decodedUri);
  if (stripped === "") {
    const tune = getFH6DefaultForm(version);
    return { tune, version, unit };
  }
  const decompressed = lzStringExports.decompressFromBase64(stripped);
  if (decompressed === null || decompressed === "") {
    throw new DecodeError();
  }
  const decoder = useFormEncoder(() => getFH6DefaultForm(version));
  try {
    const tune = decoder.decode(stripped, false);
    return { tune, version, unit };
  } catch (err) {
    console.error("FH6 decode error:", err);
    throw new DecodeError();
  }
}
function uriDecodeTolerant(s) {
  if (!s.includes("%")) return s;
  try {
    return decodeURIComponent(s);
  } catch {
    throw new DecodeError("Encoded value contains a malformed percent-escape sequence.");
  }
}
function stripUnitPrefix(encoded) {
  if (encoded.startsWith(UNIT_PREFIX_METRIC)) {
    return { unit: "Metric", stripped: encoded.slice(UNIT_PREFIX_METRIC.length) };
  }
  if (encoded.startsWith(UNIT_PREFIX_IMPERIAL)) {
    return { unit: "Imperial", stripped: encoded.slice(UNIT_PREFIX_IMPERIAL.length) };
  }
  return { unit: "Metric", stripped: encoded };
}
function validateAndMerge(payload, template, path, issues) {
  if (!isPlainObject(payload)) {
    issues.push({ path: path || "<root>", reason: "expected object" });
    return { ...template };
  }
  const templateKeys = new Set(Object.keys(template));
  const payloadKeys = new Set(Object.keys(payload));
  payloadKeys.forEach((key) => {
    if (!templateKeys.has(key)) {
      issues.push({ path: joinPath(path, key), reason: "unknown property" });
    }
  });
  const result = {};
  templateKeys.forEach((key) => {
    const nextPath = joinPath(path, key);
    const templateValue = template[key];
    const hasKey = Object.prototype.hasOwnProperty.call(payload, key);
    if (!hasKey) {
      issues.push({ path: nextPath, reason: "missing required property" });
      result[key] = templateValue;
      return;
    }
    const payloadValue = payload[key];
    if (Array.isArray(templateValue)) {
      if (!Array.isArray(payloadValue)) {
        issues.push({ path: nextPath, reason: "expected array" });
        result[key] = templateValue;
        return;
      }
      const expectedElementType = templateValue.length > 0 ? typeName(templateValue[0]) : null;
      if (expectedElementType === "string" || expectedElementType === "number") {
        result[key] = payloadValue.map((el, i) => {
          const coerced = coerceScalar(el, expectedElementType);
          if (coerced === null) {
            issues.push({ path: `${nextPath}[${i}]`, reason: `expected ${expectedElementType}` });
            return el;
          }
          return coerced;
        });
        return;
      }
      if (expectedElementType) {
        payloadValue.forEach((el, i) => {
          if (typeName(el) !== expectedElementType) {
            issues.push({ path: `${nextPath}[${i}]`, reason: `expected ${expectedElementType}` });
          }
        });
      }
      result[key] = payloadValue;
      return;
    }
    if (isPlainObject(templateValue)) {
      result[key] = validateAndMerge(
        payloadValue,
        templateValue,
        nextPath,
        issues
      );
      return;
    }
    const expectedType = typeName(templateValue);
    if (expectedType === "string" || expectedType === "number") {
      const coerced = coerceScalar(payloadValue, expectedType);
      if (coerced === null) {
        issues.push({ path: nextPath, reason: `expected ${expectedType}` });
        result[key] = templateValue;
        return;
      }
      result[key] = coerced;
      return;
    }
    if (typeName(payloadValue) !== expectedType) {
      issues.push({ path: nextPath, reason: `expected ${expectedType}` });
      result[key] = templateValue;
      return;
    }
    result[key] = payloadValue;
  });
  return result;
}
function coerceScalar(value, expected) {
  const actual = typeName(value);
  if (actual === expected) return value;
  if (expected === "string" && actual === "number") return String(value);
  if (expected === "number" && actual === "string") {
    const trimmed = value.trim();
    if (trimmed === "") return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}
function typeName(v) {
  return typeof v;
}
function isPlainObject(v) {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}
function joinPath(prefix, key) {
  return prefix ? `${prefix}.${key}` : key;
}
const errorResponseSchema = {
  type: "object",
  required: ["error", "message"],
  properties: {
    error: { type: "string", description: "Machine-readable error code." },
    message: { type: "string", description: "Human-readable explanation." }
  }
};
const validationIssueSchema = {
  type: "object",
  required: ["path", "reason"],
  properties: {
    path: {
      type: "string",
      description: "Dot-delimited path into the payload, e.g. `stats.hp`.",
      example: "stats.hp"
    },
    reason: {
      type: "string",
      description: "What was wrong at that path.",
      example: "expected string"
    }
  }
};
const validationErrorResponseSchema = {
  type: "object",
  required: ["error", "message", "issues"],
  properties: {
    error: { type: "string", enum: ["validation_failed"] },
    message: { type: "string" },
    issues: {
      type: "array",
      items: { $ref: "#/components/schemas/ValidationIssue" }
    }
  }
};
const fh6SetupSchema = {
  type: "object",
  description: "The full FH6 tune setup. Documented here at the top level only — the full nested shape (~150 leaf fields) is defined by the `FH6Setup` TypeScript type in `src/components/formatter/horizon6/FH6Setup.ts`. The encode endpoint validates the payload strictly against that shape and returns a structured `validation_failed` error listing any mismatches.",
  required: ["make", "model", "stats", "build", "tune", "conversions", "rimStyle"],
  properties: {
    make: { type: "string", description: "Car manufacturer." },
    model: { type: "string", description: "Car model name." },
    stats: { type: "object", description: "Displayed car stats (hp, weight, PI, etc.)." },
    build: { type: "object", description: "Upgrade categories (engine, drivetrain, tires and rims, etc.)." },
    tune: { type: "object", description: "Tune settings (tires, gears, alignment, springs, etc.)." },
    conversions: { type: "object", description: "Conversion selections (engine swap, drivetrain, aspiration, body kit)." },
    rimStyle: {
      type: "object",
      description: "Per-axle rim style: `{ front: { type, name }, rear: { type, name } }`."
    }
  },
  additionalProperties: false
};
const encodeResultSchema = {
  type: "object",
  required: ["encoded", "url", "version"],
  properties: {
    encoded: {
      type: "string",
      description: "The URL segment. Prefixed with `M:` for Metric or `I:` for Imperial. Base64 characters `+` / `/` / `=` are percent-encoded (`%2B` / `%2F` / `%3D`) so the segment is safe to paste directly into a browser address bar and matches exactly what vue-router produces in the SPA URL bar. Empty string when the payload matches the default form.",
      example: "M:N4Ig...%2F...%3D"
    },
    url: {
      type: "string",
      description: "Full canonical URL when `baseUrl` is available; otherwise a path.",
      example: "https://optn.club/formatter/forza/horizon6/v1/M:N4Ig...%2F...%3D"
    },
    version: {
      type: "string",
      enum: getKnownVersions(),
      description: "FH6 formatter version used to encode."
    }
  }
};
const decodeResultSchema = {
  type: "object",
  required: ["tune", "version", "unit"],
  properties: {
    tune: { $ref: "#/components/schemas/FH6Setup" },
    version: {
      type: "string",
      enum: getKnownVersions()
    },
    unit: {
      type: "string",
      enum: ["Metric", "Imperial"],
      description: "Unit inferred from the encoded segment prefix. `M:` → Metric, `I:` → Imperial, no prefix → Metric (mirrors SPA URL behavior)."
    }
  }
};
const versionParameter = {
  name: "version",
  in: "path",
  required: true,
  description: "FH6 formatter version.",
  schema: {
    type: "string",
    enum: getKnownVersions()
  }
};
const openApiSpec = {
  openapi: "3.1.0",
  info: {
    title: "OPTN.club API",
    version: "1.0.0",
    description: "HTTP API for the OPTN.club Forza tune formatter. Enables external tools (for example, tools that read tunes directly from the game files) to convert Forza Horizon 6 tune data to and from the shareable, mangled base64 URL segment used by the FH6 formatter web UI.",
    license: {
      name: "See the project repository for license terms."
    }
  },
  servers: [
    { url: "https://optn.club/api", description: "Production" },
    { url: "http://localhost:8080/api", description: "Local development" }
  ],
  tags: [
    { name: "FH6", description: "Forza Horizon 6 encode / decode." },
    { name: "Meta", description: "Machine-readable API metadata." }
  ],
  paths: {
    "/formatter/forza/horizon6/{version}/encode": {
      post: {
        tags: ["FH6"],
        summary: "Encode an FH6 tune payload into a shareable URL segment.",
        description: "Accepts an `FH6Setup` JSON payload and returns the mangled, lz-string base64 URL segment used by the FH6 formatter. Reuses the exact same encoding pipeline as the SPA, so the result opens directly in the web UI.",
        parameters: [
          versionParameter,
          {
            name: "unit",
            in: "query",
            required: false,
            description: "Unit prefix embedded in the encoded segment. Defaults to `metric`.",
            schema: { type: "string", enum: ["metric", "imperial"] }
          }
        ],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/FH6Setup" }
            }
          }
        },
        responses: {
          200: {
            description: "Successfully encoded.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/EncodeResult" }
              }
            }
          },
          400: {
            description: "Validation failed or invalid unit.",
            content: {
              "application/json": {
                schema: {
                  oneOf: [
                    { $ref: "#/components/schemas/ValidationErrorResponse" },
                    { $ref: "#/components/schemas/ErrorResponse" }
                  ]
                }
              }
            }
          },
          404: {
            description: "Unknown FH6 version.",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } }
            }
          },
          405: {
            description: "Only POST is supported.",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } }
            }
          },
          500: {
            description: "Encoder bundle unavailable or internal error.",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } }
            }
          }
        }
      }
    },
    "/formatter/forza/horizon6/{version}/decode": {
      post: {
        tags: ["FH6"],
        summary: "Decode a URL segment back into an FH6 tune payload.",
        description: "Accepts the mangled base64 URL segment (with or without the `M:` / `I:` unit prefix) and returns the reconstructed `FH6Setup`. Mirrors the SPA's URL-reading behavior: empty input yields the default form; missing prefix is treated as Metric.",
        parameters: [versionParameter],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: {
                type: "object",
                required: ["encoded"],
                properties: {
                  encoded: {
                    type: "string",
                    description: "The encoded URL segment. May include the `M:` / `I:` prefix. Accepts both the percent-encoded form emitted by /encode (e.g. `M:N4Ig...%2F...%3D`) and the raw lz-string base64. Empty string returns the default form.",
                    example: "M:N4Ig...%2F...%3D"
                  }
                }
              }
            }
          }
        },
        responses: {
          200: {
            description: "Successfully decoded.",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/DecodeResult" }
              }
            }
          },
          400: {
            description: "Missing `encoded` field or the string could not be decoded.",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } }
            }
          },
          404: {
            description: "Unknown FH6 version.",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } }
            }
          },
          405: {
            description: "Only POST is supported.",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } }
            }
          },
          500: {
            description: "Encoder bundle unavailable or internal error.",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } }
            }
          }
        }
      }
    },
    "/openapi.json": {
      get: {
        tags: ["Meta"],
        summary: "Get this OpenAPI 3.1 document.",
        description: "Returns the API specification as JSON. Point Postman, Insomnia, Stoplight, or any other OpenAPI-aware tool at this URL to auto-generate a client or explore the API interactively.",
        responses: {
          200: {
            description: "The OpenAPI 3.1 document.",
            content: {
              "application/json": { schema: { type: "object" } }
            }
          },
          405: {
            description: "Only GET is supported.",
            content: {
              "application/json": { schema: { $ref: "#/components/schemas/ErrorResponse" } }
            }
          }
        }
      }
    }
  },
  components: {
    schemas: {
      FH6Setup: fh6SetupSchema,
      EncodeResult: encodeResultSchema,
      DecodeResult: decodeResultSchema,
      ValidationIssue: validationIssueSchema,
      ValidationErrorResponse: validationErrorResponseSchema,
      ErrorResponse: errorResponseSchema
    }
  }
};
function createFh6Router(options = {}) {
  const router = express.Router();
  const bodyLimit = options.bodyLimit ?? "256kb";
  router.use(express.json({ limit: bodyLimit }));
  router.post("/formatter/forza/horizon6/:version/encode", encodeHandler);
  router.post("/formatter/forza/horizon6/:version/decode", decodeHandler);
  router.get("/openapi.json", openApiHandler);
  router.all("/formatter/forza/horizon6/:version/encode", methodNotAllowed("POST"));
  router.all("/formatter/forza/horizon6/:version/decode", methodNotAllowed("POST"));
  router.all("/openapi.json", methodNotAllowed("GET"));
  return router;
}
function methodNotAllowed(allow) {
  return (_req, res) => {
    res.set("Allow", allow);
    res.status(405).json({
      error: "method_not_allowed",
      message: `Only ${allow} is supported.`
    });
  };
}
function openApiHandler(_req, res) {
  res.status(200).json(openApiSpec);
}
function encodeHandler(req, res, _next) {
  const version = String(req.params.version);
  if (!isKnownVersion(version)) {
    return res.status(404).json({
      error: "unknown_version",
      message: `Unknown FH6 version "${version}".`,
      knownVersions: getKnownVersions()
    });
  }
  const unitRaw = req.query.unit ?? (req.body && req.body.unit);
  const unit = parseUnit(unitRaw);
  if (unit === null) {
    return res.status(400).json({
      error: "invalid_unit",
      message: 'Unit must be "metric" or "imperial".'
    });
  }
  const payload = extractPayload(req.body);
  try {
    const result = encodeFH6(payload, {
      version,
      unit,
      baseUrl: absoluteBaseUrl(req)
    });
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof ValidationError) {
      return res.status(400).json({
        error: "validation_failed",
        message: err.message,
        issues: err.issues
      });
    }
    console.error("FH6 encode error:", err);
    return res.status(500).json({ error: "internal_error", message: "Failed to encode FH6 payload." });
  }
}
function decodeHandler(req, res, _next) {
  const version = String(req.params.version);
  if (!isKnownVersion(version)) {
    return res.status(404).json({
      error: "unknown_version",
      message: `Unknown FH6 version "${version}".`,
      knownVersions: getKnownVersions()
    });
  }
  const encoded = req.body && typeof req.body === "object" ? req.body.encoded : void 0;
  if (typeof encoded !== "string") {
    return res.status(400).json({
      error: "missing_encoded",
      message: 'Request body must include an "encoded" string field.'
    });
  }
  try {
    const result = decodeFH6(encoded, { version });
    return res.status(200).json(result);
  } catch (err) {
    if (err instanceof DecodeError) {
      return res.status(400).json({
        error: "decode_failed",
        message: err.message
      });
    }
    console.error("FH6 decode error:", err);
    return res.status(500).json({ error: "internal_error", message: "Failed to decode FH6 payload." });
  }
}
function parseUnit(value) {
  if (value === void 0 || value === null || value === "") return "Metric";
  const normalized = String(value).toLowerCase();
  if (normalized === "imperial" || normalized === "i") return "Imperial";
  if (normalized === "metric" || normalized === "m") return "Metric";
  return null;
}
function absoluteBaseUrl(req) {
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "http";
  const host = req.headers.host;
  return host ? `${proto}://${host}` : "";
}
function extractPayload(body) {
  if (!body || typeof body !== "object") return body;
  const obj = body;
  if ("build" in obj && "tune" in obj) return obj;
  if ("tuneSetup" in obj && typeof obj.tuneSetup === "object") return obj.tuneSetup;
  if ("tune" in obj && typeof obj.tune === "object" && !("build" in obj)) return obj.tune;
  return obj;
}
exports.DecodeError = DecodeError;
exports.ValidationError = ValidationError;
exports.createFh6Router = createFh6Router;
exports.decodeFH6 = decodeFH6;
exports.encodeFH6 = encodeFH6;
exports.getFH6DefaultForm = getFH6DefaultForm;
exports.getKnownVersions = getKnownVersions;
exports.isKnownVersion = isKnownVersion;
